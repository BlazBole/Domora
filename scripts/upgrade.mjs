// Compatibility entry point for upgrading an existing local installation.
import { run } from './instance.mjs';
run(process.execPath,['scripts/setup.mjs','--env','prod']);
run(process.execPath,['scripts/runtime.mjs','prod','deploy']);
