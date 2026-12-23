// The playground imports the same renderer the Action runs; publishing it is just a copy.
import { cpSync, rmSync } from "node:fs";
rmSync("_site", { recursive: true, force: true });
cpSync("site", "_site", { recursive: true });
cpSync("src", "_site/src", { recursive: true });
cpSync("docs/img/social.png", "_site/social.png");
