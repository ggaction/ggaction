import { inspectExpressionV2 } from "./expressionAst.js";
import { requireStringValue as requireName, unknownOption } from "../core/validation.js";
import { annotateError } from "../core/diagnostics.js";
import { cloneAndFreeze, isPlainObject } from "../core/immutable.js";
import { requireRegressionStatisticsSource, REGRESSION_STATISTIC_FIELDS } from "./regression/statistics.js";
import { scalarKey } from "./transformKeys.js";
import { validateValueFormat } from "./valueFormat.js";

const STORAGE_TYPES = new Set([
  "number", "string", "boolean", "array", "object", "unknown", "mixed"
]);
const DECLARED_STORAGE_TYPES = new Set([
  "number", "string", "boolean", "array", "object"
]);
// `title` and `format` declare how a field is shown, once, with the data:
// axis and legend titles and value labels read them wherever they show it.
const FIELD_KEYS = Object.freeze([
  "name", "storageType", "nullable", "optional", "title", "format", "lineage"
]);
const SOURCE_FIELD_KEYS = Object.freeze([
  "name", "storageType", "nullable", "optional", "title", "format"
]);

function rejectUnknownKeys(value, keys, label) {
  const unknown = Object.keys(value).find(key => !keys.includes(key));
  if (unknown !== undefined) throw unknownOption(new Error(`Unknown ${label} property "${unknown}".`), unknown);
}


function valueStorageType(value) {
  if (typeof value === "number") return "number";
  if (typeof value === "string") return "string";
  if (typeof value === "boolean") return "boolean";
  if (Array.isArray(value)) return "array";
  if (isPlainObject(value)) return "object";
  return "unknown";
}

function normalizeLineage(value, label) {
  if (!isPlainObject(value)) throw new TypeError(`${label} must be a plain object.`);
  rejectUnknownKeys(value, ["inputs", "owner", "role"], label);
  if (!Array.isArray(value.inputs)) throw new TypeError(`${label} inputs must be an array.`);
  const inputs = value.inputs.map((input, index) => {
    if (!isPlainObject(input)) throw new TypeError(`${label} input ${index} must be a plain object.`);
    rejectUnknownKeys(input, ["data", "field"], `${label} input ${index}`);
    return {
      data: requireName(input.data, `${label} input ${index} data`),
      field: requireName(input.field, `${label} input ${index} field`)
    };
  });
  return {
    inputs,
    owner: requireName(value.owner, `${label} owner`),
    role: requireName(value.role, `${label} role`)
  };
}

function normalizeField(value, index, { declared = false } = {}) {
  if (!isPlainObject(value)) throw new TypeError(`Dataset schema field ${index} must be a plain object.`);
  rejectUnknownKeys(
    value,
    declared ? SOURCE_FIELD_KEYS : FIELD_KEYS,
    `dataset schema field ${index}`
  );
  // Stored row keys are lossless; action field references still require non-empty names.
  const name = value.name === "" ? "" : requireName(value.name, `Dataset schema field ${index} name`);
  const allowed = declared ? DECLARED_STORAGE_TYPES : STORAGE_TYPES;
  if (!allowed.has(value.storageType)) {
    throw new Error(`Unsupported dataset schema storageType "${value.storageType}".`);
  }
  for (const key of ["nullable", "optional"]) {
    if (value[key] !== undefined && typeof value[key] !== "boolean") {
      throw new TypeError(`Dataset schema field ${index} ${key} must be a boolean.`);
    }
  }
  if (value.title !== undefined && (typeof value.title !== "string" || value.title.trim() === "")) {
    throw annotateError(new TypeError(`Dataset schema field ${index} title must be a non-empty string.`),
      { code: "invalid-value", reason: "bad-value", optionPath: `schema.fields.${index}.title` });
  }
  if (value.format !== undefined) validateValueFormat(value.format, `Dataset schema field ${index} format`);
  return {
    name,
    storageType: value.storageType,
    nullable: value.nullable ?? false,
    optional: value.optional ?? false,
    ...(value.title === undefined ? {} : { title: value.title }),
    ...(value.format === undefined ? {} : { format: value.format }),
    ...(value.lineage === undefined
      ? {}
      : { lineage: normalizeLineage(value.lineage, `Dataset schema field ${index} lineage`) })
  };
}

export function normalizeSourceSchema(value) {
  if (!isPlainObject(value)) throw new TypeError("Dataset schema must be a plain object.");
  rejectUnknownKeys(value, ["fields"], "dataset schema");
  if (!Array.isArray(value.fields)) throw new TypeError("Dataset schema fields must be an array.");
  const fields = value.fields.map((field, index) => normalizeField(field, index, { declared: true }));
  if (new Set(fields.map(field => field.name)).size !== fields.length) {
    throw new Error("Dataset schema field names must be unique.");
  }
  return cloneAndFreeze({
    version: 1,
    completeness: "known",
    origin: "declared",
    fields
  });
}

export function validateDatasetSchema(value) {
  if (!isPlainObject(value)) throw new TypeError("Dataset schema must be a plain object.");
  rejectUnknownKeys(value, ["version", "completeness", "origin", "fields"], "dataset schema");
  if (value.version !== 1) throw new Error(`Unsupported dataset schema version "${value.version}".`);
  if (!["known", "unknown"].includes(value.completeness)) {
    throw new Error(`Unsupported dataset schema completeness "${value.completeness}".`);
  }
  if (!["declared", "inferred", "derived"].includes(value.origin)) {
    throw new Error(`Unsupported dataset schema origin "${value.origin}".`);
  }
  if (!Array.isArray(value.fields)) throw new TypeError("Dataset schema fields must be an array.");
  const fields = value.fields.map((field, index) => normalizeField(field, index));
  if (new Set(fields.map(field => field.name)).size !== fields.length) {
    throw new Error("Dataset schema field names must be unique.");
  }
  if (value.completeness === "unknown" && fields.length > 0) {
    throw new Error("Unknown dataset schema cannot contain known fields.");
  }
  return cloneAndFreeze({
    version: 1,
    completeness: value.completeness,
    origin: value.origin,
    fields
  });
}

export function inferDatasetSchema(values, { origin = "inferred" } = {}) {
  if (!Array.isArray(values)) throw new TypeError("Dataset schema inference requires row values.");
  if (values.length === 0) {
    return cloneAndFreeze({ version: 1, completeness: "unknown", origin, fields: [] });
  }
  const records = new Map();
  for (const row of values) {
    for (const name of Object.keys(row)) {
      if (!records.has(name)) records.set(name, { types: new Set(), nullable: false, present: 0 });
      const record = records.get(name);
      const value = row[name];
      if (value !== undefined) record.present += 1;
      if (value === null) record.nullable = true;
      else if (value !== undefined) record.types.add(valueStorageType(value));
    }
  }
  const fields = [...records].map(([name, record]) => ({
    name,
    storageType: record.types.size === 0
      ? "unknown"
      : record.types.size === 1 ? [...record.types][0] : "mixed",
    nullable: record.nullable,
    optional: record.present < values.length
  }));
  return cloneAndFreeze({ version: 1, completeness: "known", origin, fields });
}

export function validateRowsAgainstSchema(values, schema, label = "Dataset") {
  const normalized = validateDatasetSchema(schema);
  if (normalized.completeness !== "known") return normalized;
  const fields = new Map(normalized.fields.map(field => [field.name, field]));
  for (let rowIndex = 0; rowIndex < values.length; rowIndex += 1) {
    const row = values[rowIndex];
    if (normalized.origin === "declared") {
      const unknown = Object.keys(row).find(name => !fields.has(name));
      if (unknown !== undefined) throw new Error(`${label} row ${rowIndex} contains undeclared field "${unknown}".`);
    }
    for (const field of normalized.fields) {
      const present = Object.hasOwn(row, field.name) && row[field.name] !== undefined;
      if (!present) {
        if (!field.optional) throw new Error(`${label} row ${rowIndex} requires field "${field.name}".`);
        continue;
      }
      const value = row[field.name];
      if (value === null) {
        if (!field.nullable) throw new TypeError(`${label} field "${field.name}" cannot be null at row ${rowIndex}.`);
        continue;
      }
      if (!["unknown", "mixed"].includes(field.storageType) && valueStorageType(value) !== field.storageType) {
        throw new TypeError(`${label} field "${field.name}" must contain ${field.storageType} values; invalid row ${rowIndex}.`);
      }
    }
  }
  return normalized;
}

export function schemaField(schema, name) {
  return validateDatasetSchema(schema).fields.find(field => field.name === name);
}

export function assertFieldsAvailable(schema, fields, { data, operation } = {}) {
  const normalized = validateDatasetSchema(schema);
  const unique = [...new Set(fields.filter(field => typeof field === "string" && field.length > 0))];
  for (const field of unique) {
    if (normalized.completeness !== "known" || schemaField(normalized, field) === undefined) {
      // A field the rows lack is a value of the request, answered with the columns they have.
      const columns = normalized.fields.map(entry => entry.name).filter(name => !name.startsWith("__"));
      throw annotateError(new Error(
        `Dataset "${data ?? "unknown"}" does not contain field "${field}".` +
        (columns.length === 0 ? "" : ` Its columns are ${columns.map(name => `"${name}"`).join(", ")}.`)
      ), {
        code: "invalid-value",
        reason: "field-unavailable",
        operation,
        optionPath: "field",
        resourceId: data,
        field,
        candidates: columns
      });
    }
  }
  return normalized;
}

function expressionFields(expression, output = []) {
  if (!isPlainObject(expression)) return output;
  if (Object.hasOwn(expression, "version")) return [...output, ...inspectExpressionV2(expression).fields];
  if (typeof expression.field === "string") output.push(expression.field);
  for (const value of Object.values(expression)) {
    if (Array.isArray(value)) value.forEach(item => expressionFields(item, output));
    else if (isPlainObject(value)) expressionFields(value, output);
  }
  return output;
}

export function transformInputFields(transform) {
  const result = [];
  const add = value => {
    if (typeof value === "string" && value.length > 0) result.push(value);
    else if (Array.isArray(value)) value.forEach(add);
  };
  add(transform.field);
  add(transform.visibility?.field);
  add(transform.x);
  add(transform.x?.field);
  add(transform.y);
  add(transform.y?.field);
  add(transform.category);
  add(transform.group);
  add(transform.value);
  add(transform.key);
  add(transform.groupBy);
  add(transform.partitionBy);
  add(transform.fields);
  if (transform.type === "graphSubset") add(transform.nodeKey);
  else add(transform.keys);
  add(transform.weight?.field ?? transform.weight);
  add(transform.placement?.categoryField);
  add(transform.placement?.series?.field);
  add(transform.placement?.split?.field);
  add(transform.sortBy?.map(item => item.field));
  if (transform.type === "window") {
    const generated = new Set();
    for (const item of transform.operations ?? []) {
      if (typeof item.field === "string" && !generated.has(item.field)) add(item.field);
      add(item.orderBy);
      if (typeof item.as === "string") generated.add(item.as);
    }
  } else {
    add(transform.operations?.flatMap(item => [item.field, item.orderBy]));
  }
  add(transform.aggregates?.flatMap(item => [item.field, item.op?.orderBy]));
  add(expressionFields(transform.expression));
  add(expressionFields(transform.where));
  return [...new Set(result)];
}

function inheritedField(schema, name) {
  const field = schema.fields.find(item => item.name === name);
  return field === undefined ? undefined : { ...field };
}

function generatedField(name, storageType, transform, role, inputs = []) {
  return {
    name,
    storageType,
    nullable: !["count", "valid", "missing", "rowNumber", "rank", "denseRank"].includes(role),
    optional: false,
    lineage: {
      inputs: inputs
        .filter(field => typeof field === "string" && field.length > 0)
        .map(field => ({ data: transform.__sourceId ?? "source", field })),
      owner: transform.__ownerId ?? transform.type,
      role
    }
  };
}

export function datasetSchemaContext(source,transform,ownerId,resolveInput) {
  const context={sourceId:source.id,ownerId,sourceTransform:source.transform?.[0]};
  if(transform.type==="lookup"){
    const input=resolveInput(transform.lookup.data);
    if(input?.schema===undefined)throw new Error(`Lookup dataset "${transform.lookup.data}" requires schema.`);
    assertFieldsAvailable(source.schema,[transform.field],{data:source.id,operation:"Lookup"});
    assertFieldsAvailable(input.schema,[transform.lookup.key,...transform.lookup.fields],{data:input.id,operation:"Lookup"});
    context.lookupSchema=input.schema;context.lookupSourceId=input.id;
  }
  return context;
}

export function deriveTransformSchema(inputSchema, transform, values, { sourceId, ownerId, sourceTransform,lookupSchema,lookupSourceId } = {}) {
  const input = validateDatasetSchema(inputSchema);
  if(transform.type==="lookup"){
    const right=validateDatasetSchema(lookupSchema),fields=input.fields.map(field=>({...field}));
    for(let i=0;i<transform.lookup.fields.length;i++){
      const field=transform.lookup.fields[i],name=transform.lookup.as[i];
      if(fields.some(f=>f.name===name))throw new Error(`Lookup output field "${name}" already exists in primary data.`);
      const inherited=right.fields.find(f=>f.name===field);
      const references=[{data:sourceId,field:transform.field},{data:lookupSourceId,field:transform.lookup.key},{data:lookupSourceId,field}];
      fields.push({name,storageType:inherited?.storageType??"unknown",nullable:true,optional:false,lineage:{
        inputs:[...new Map(references.map(r=>[JSON.stringify(r),r])).values()],owner:ownerId,role:`lookup:${field}`
      }});
    }
    return cloneAndFreeze({version:1,completeness:input.completeness==="known"||fields.length>0?"known":"unknown",origin:"derived",fields});
  }
  const definition = { ...transform, __sourceId: sourceId, __ownerId: ownerId };
  const retain = ["filter", "markFilter", "graphSubset", "sort", "computed", "timeUnit", "window", "normalize", "stack", "impute", "complete"];
  // Computed box outliers are source observations: an empty result still has
  // the source columns, so a dependent filter on them stays valid.
  const sourceRows = retain.includes(transform.type) ||
    transform.type === "boxOutlier" && transform.method !== "precomputed";
  let fields = sourceRows ? input.fields.map(field => ({ ...field })) : [];
  const push = field => {
    if (field === undefined) return;
    fields = fields.filter(item => item.name !== field.name);
    fields.push(field);
  };
  if (transform.type === "pivot") {
    fields = transform.groupBy.map(name => inheritedField(input, name)).filter(Boolean);
    const inputs = [...new Set([...transform.groupBy, transform.field, transform.value])];
    for (const column of transform.columns) {
      const field = generatedField(column.as, "number", definition,
        `column:${scalarKey(column.value, "Pivot column value")}`, inputs);
      field.nullable = transform.fill === null || !["sum", "count"].includes(transform.op);
      push(field);
    }
  } else if (transform.type === "summary") {
    fields = transform.groupBy.map(name => inheritedField(input, name)).filter(Boolean);
    for (const item of transform.aggregates) {
      const op = typeof item.op === "string" ? item.op : item.op.op;
      push(generatedField(item.as, "number", definition, op, item.field ? [item.field] : []));
    }
    if (transform.members !== undefined) push(generatedField(transform.members, "array", definition, "members"));
  } else if (transform.type === "bin") {
    fields = [
      generatedField(transform.as.lower, "number", definition, "lower", [transform.field]),
      generatedField(transform.as.upper, "number", definition, "upper", [transform.field]),
      generatedField(transform.as.count, "number", definition, "count", [transform.field])
    ];
    if (transform.as.members !== undefined) push(generatedField(transform.as.members, "array", definition, "members"));
  } else if (transform.type === "bin2d") {
    fields = [
      generatedField(transform.as.x0, "number", definition, "x0", [transform.x]),
      generatedField(transform.as.x1, "number", definition, "x1", [transform.x]),
      generatedField(transform.as.y0, "number", definition, "y0", [transform.y]),
      generatedField(transform.as.y1, "number", definition, "y1", [transform.y]),
      generatedField(transform.as.count, "number", definition, "count", [transform.x, transform.y])
    ];
    if (transform.as.members !== undefined) push(generatedField(transform.as.members, "array", definition, "members"));
  } else if (transform.type === "regressionStatistics") {
    const fit = requireRegressionStatisticsSource({ transform: sourceTransform === undefined ? [] : [sourceTransform] });
    fields = [
      ...(fit.groupBy === undefined ? [] : [inheritedField(input, fit.groupBy)]),
      ...REGRESSION_STATISTIC_FIELDS.map(name => generatedField(name, "number", definition, name))
    ].filter(Boolean);
  } else if (transform.type === "regression") {
    // A field fitted against itself is one column: its fit is the field.
    fields = [...new Set([transform.x, transform.y])].map(name => inheritedField(input, name)).filter(Boolean);
    if (transform.groupBy !== undefined) fields.unshift(inheritedField(input, transform.groupBy));
    if (transform.interval !== false && transform.method !== "loess") {
      push(generatedField("__regression_ci_lower", "number", definition, "lower", [transform.x, transform.y]));
      push(generatedField("__regression_ci_upper", "number", definition, "upper", [transform.x, transform.y]));
    }
  } else if (transform.type === "density") {
    fields = [
      ...(transform.groupBy === undefined ? [] : [inheritedField(input, transform.groupBy)]),
      ...(transform.placement?.series === undefined ? [] : [inheritedField(input, transform.placement.series.field)]),
      ...(transform.placement?.split === undefined ? [] : [inheritedField(input, transform.placement.split.field)]),
      generatedField(transform.as[0], "number", definition, "value", [transform.field]),
      generatedField(transform.as[1], "number", definition, "density", [transform.field])
    ].filter(Boolean);
    if (transform.groupBy === undefined && transform.placement !== undefined) {
      push(generatedField(transform.placement.categoryField, "string", definition, "category"));
    }
  } else if (transform.type === "interval") {
    fields = transform.groupBy.map(name => inheritedField(input, name)).filter(Boolean);
    push(generatedField(transform.as.center, "number", definition, "center", [transform.field]));
    push(generatedField(transform.as.lower, "number", definition, "lower", [transform.field]));
    push(generatedField(transform.as.upper, "number", definition, "upper", [transform.field]));
  } else if (transform.type === "ecdf") {
    fields = transform.groupBy.map(name => inheritedField(input, name)).filter(Boolean);
    push(generatedField(transform.as.value, "number", definition, "value", [transform.field]));
    push(generatedField(transform.as.cumulative, "number", definition, "cumulative", [transform.field]));
    push(generatedField(transform.as.probability, "number", definition, "probability", [transform.field]));
  } else if (transform.type === "computed") {
    push(generatedField(transform.as, "unknown", definition, "value", expressionFields(transform.expression)));
  } else if (transform.type === "complete" && transform.calendar !== undefined) {
    push({ ...inheritedField(input, transform.key), name: transform.key, storageType: "number" });
    for (const [name, value] of Object.entries(transform.fill)) {
      if (!fields.some(field => field.name === name)) {
        const field = generatedField(name, value === null ? "unknown" : typeof value, definition, `fill:${name}`);
        field.nullable = value === null;
        field.optional = true;
        push(field);
      }
    }
    if (transform.members !== undefined) push(generatedField(transform.members, "array", definition, "members"));
  } else if (transform.type === "timeUnit") {
    push(generatedField(transform.as, "number", definition, "value", [transform.field]));
  } else if (transform.type === "window") {
    for (const item of transform.operations) {
      push(generatedField(
        item.as,
        ["lag", "lead"].includes(item.op) ? "unknown" : "number",
        definition,
        item.op,
        item.field ? [item.field] : []
      ));
    }
  } else if (transform.type === "normalize") {
    push(generatedField(transform.as, "number", definition, "value", [transform.field]));
  } else if (transform.type === "stack") {
    for (const [role, name] of Object.entries(transform.as ?? {})) {
      push(generatedField(name, "number", definition, role, [transform.field]));
    }
  } else if (transform.type === "flatten") {
    fields = input.fields.map(field => ({ ...field }));
    transform.fields.forEach((field, index) => {
      push(generatedField(transform.as[index], "unknown", definition, `value:${field}`, [field]));
    });
  } else if (transform.type === "fold") {
    fields = input.fields.filter(field => !transform.fields.includes(field.name)).map(field => ({ ...field }));
    push(generatedField(transform.as.key, "string", definition, "key", transform.fields));
    push(generatedField(transform.as.value, "unknown", definition, "value", transform.fields));
  }
  const inferred = Array.isArray(values) && values.length > 0
    ? inferDatasetSchema(values, { origin: "derived" })
    : undefined;
  if (inferred !== undefined) {
    const actual = new Map(inferred.fields.map(field => [field.name, field]));
    fields = fields.map(planned => {
      const field = actual.get(planned.name);
      if (field === undefined) {
        return ["complete", "impute"].includes(transform.type)
          ? { ...planned, optional: true }
          : planned;
      }
      if (planned.lineage === undefined && !["complete", "impute"].includes(transform.type)) {
        return planned;
      }
      return { ...planned, storageType: ["regressionStatistics", "timeUnit", "pivot"].includes(transform.type) && planned.storageType === "number"
        ? "number" : field.storageType, nullable: field.nullable, optional: field.optional };
    });
    for (const field of inferred.fields) {
      if (!fields.some(planned => planned.name === field.name)) fields.push(field);
    }
  }
  return cloneAndFreeze({
    version: 1,
    completeness: input.completeness === "known" || fields.length > 0 ? "known" : "unknown",
    origin: "derived",
    fields: input.completeness === "known" || fields.length > 0 ? fields : []
  });
}
