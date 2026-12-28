/** Re-export shared watch-box geometry used by the COP map and Convex. */
export {
  WATCH_BOX_MIN_SPAN_DEG,
  WATCH_BOX_MAX_SPAN_DEG,
  WATCH_BOX_MAX_PER_USER,
  normalizeWatchBox,
  isValidWatchBox,
  pointInWatchBox,
  hitsInsideBox,
  occupancyKey,
  detectWatchEntries,
  boxLeafletBounds,
  defaultWatchBoxName,
  type WatchBoxGeom,
  type WatchHit,
} from "../convex/lib/watchBoxes";
