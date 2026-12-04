export { BranchIdError } from "@/lib/branches/errors"
export { branchRegistry } from "@/lib/branches/registry"
export {
  branchForLegacyPublicRoutes,
  capabilityEnabled,
  enabledBranches,
  findBranchBySlug,
  requireBranch,
  withBranchId,
} from "@/lib/branches/resolve"
export { branchCapabilities } from "@/lib/branches/types"
export type { Branch, BranchCapability, BranchOperations, BranchStatus } from "@/lib/branches/types"
