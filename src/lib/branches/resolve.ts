import { BranchIdError } from "@/lib/branches/errors"
import { branchRegistry } from "@/lib/branches/registry"
import type { Branch, BranchCapability } from "@/lib/branches/types"

function requireBranch(value: unknown, registry: readonly Branch[] = branchRegistry): Branch {
  if (typeof value !== "string" || value.trim() === "") throw new BranchIdError("empty")
  const found = registry.find((branch) => branch.id === value)
  if (!found) throw new BranchIdError("unknown")
  return found
}

function findBranchBySlug(slug: string, registry: readonly Branch[] = branchRegistry): Branch | null {
  if (slug.trim() === "") return null
  return registry.find((branch) => branch.slug === slug) ?? null
}

/** Rutas históricas de Restaurant. No sirve para tapar un id inválido. */
function branchForLegacyPublicRoutes(registry: readonly Branch[] = branchRegistry): Branch {
  const matches = registry.filter((branch) => branch.legacyPublicRoutes)
  if (matches.length !== 1) throw new BranchIdError("legacy")
  const match = matches[0]
  if (!match) throw new BranchIdError("legacy")
  return match
}

function capabilityEnabled(branch: Branch, capability: BranchCapability) {
  return branch.capabilities[capability] === true
}

function enabledBranches(registry: readonly Branch[] = branchRegistry) {
  return registry.filter((branch) => branch.status === "active")
}

/** Pega el id ya validado. Un id desconocido no pasa a ser `restaurant`. */
function withBranchId<T extends object>(value: unknown, data: T, registry: readonly Branch[] = branchRegistry) {
  const branch = requireBranch(value, registry)
  return { ...data, branchId: branch.id }
}

export { branchForLegacyPublicRoutes, capabilityEnabled, enabledBranches, findBranchBySlug, requireBranch, withBranchId }
