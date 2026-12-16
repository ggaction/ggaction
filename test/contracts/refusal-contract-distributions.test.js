import { registerRefusalContract } from "../support/refusalContract.js";

// The refusal contract (test/support/refusalContract.js) is registered in
// parts, one test file each, so its parts run side by side.
registerRefusalContract("distributions");
