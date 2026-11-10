import { resolveInstance,compose } from './instance.mjs';
const i=resolveInstance('prod');compose(i,['build','backup']);compose(i,['run','--rm','--no-deps','backup','--once']);
