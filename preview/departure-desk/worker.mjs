// This is the separate preview entrypoint; it is deliberately not part of worker/index.mjs.
import {createPreviewHandler} from './handler.mjs';
import {assets} from './assets.generated.mjs';
export default {fetch:createPreviewHandler(assets,{expectedOrigin:'https://london-advanced-departure-desk-preview.ppastorin.workers.dev'})};
