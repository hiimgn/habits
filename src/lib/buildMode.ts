declare const __HABITS_STANDALONE__: boolean | undefined;

/**
 * True when building the Standalone edition (`VITE_STANDALONE=1`),
 * which strips all OMV / NAS LAN sync UI and network code from the bundle.
 */
export const IS_STANDALONE: boolean =
  typeof __HABITS_STANDALONE__ !== 'undefined'
    ? __HABITS_STANDALONE__
    : typeof process !== 'undefined' && process.env?.VITE_STANDALONE === '1';
