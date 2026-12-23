import { run } from "../src/action.js";

run().catch((error) => {
  // Workflow commands are line based; %0A keeps a multi-line hint in one annotation.
  console.log(`::error::${error.message.replace(/%/g, "%25").replace(/\r?\n/g, "%0A")}`);
  process.exitCode = 1;
});
