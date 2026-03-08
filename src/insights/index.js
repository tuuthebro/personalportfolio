/**
 * src/insights/index.js
 *
 * Public API for the Insights & Recommendations module.
 */

export {
  generateRuleBasedRecommendations,
  generateAIRecommendations,
} from "./recommendationEngine.js";

export {
  enqueue,
  approve,
  reject,
  requestRevision,
  getEntries,
  getEntry,
  drainApproved,
  clearQueue,
} from "./approvalQueue.js";
