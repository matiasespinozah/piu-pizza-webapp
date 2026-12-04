import "server-only"

import { type DocumentReference, FieldPath, type Transaction } from "firebase-admin/firestore"

import { CasaDataError } from "@/lib/casa/errors"
import { casaConfigChangeConflicts, liveOccupations, readCasaDay, type CasaOccupation } from "@/lib/casa/reservations"
import { requireDocumentId, requireVisitDate } from "@/lib/casa/ids"
import type { CasaCollection } from "@/lib/casa/locations"
import { requireCasaCollection } from "@/lib/casa/locations"
import {
  casaOperationLimits,
  parseCasaOperationalBlock,
  parseCasaOperationalCombination,
  parseCasaOperationalException,
  parseCasaOperationalTable,
  parseCasaOperationalZone,
  parseCasaOperationsSettings,
  readCasaOperationsSettings,
  type CasaOperationalBlock,
  type CasaOperationalCombination,
  type CasaOperationalException,
  type CasaOperationalTable,
  type CasaOperationalZone,
  type CasaOperationsGraph,
  type CasaOperationsSettings,
} from "@/lib/casa/operations"
import { assessCasaOperations, resolveCasaDay, validateCasaOperations } from "@/lib/casa/operations-rules"
import { casaBranchSnapshot } from "@/lib/casa/state"
import { assertCasaDataTarget } from "@/lib/casa/target"
import { clockToMinutes } from "@/lib/casa/time"
import { casaDocumentRef } from "@/server/casa/store"
import { getDb } from "@/server/firebase/firestore"

type ZoneInput = Omit<CasaOperationalZone, "fixture" | "purpose" | "createdAt" | "updatedAt">
type TableInput = Omit<CasaOperationalTable, "fixture" | "purpose" | "createdAt" | "updatedAt">
type CombinationInput = Omit<CasaOperationalCombination, "fixture" | "purpose" | "createdAt" | "updatedAt">
type ExceptionInput = Omit<CasaOperationalException, "fixture" | "purpose" | "createdAt" | "updatedAt">
type BlockInput = Omit<CasaOperationalBlock, "fixture" | "purpose" | "createdAt" | "updatedAt">
type SettingsInput = Omit<CasaOperationsSettings, "fixture" | "purpose" | "createdAt" | "updatedAt" | "onlineReservations">

type CasaWriteGate = (tx: Transaction) => Promise<void>

type CasaOperationsBundle = {
  zones: { id: string; input: ZoneInput }[]
  tables: { id: string; input: TableInput }[]
  combinations: { id: string; input: CombinationInput }[]
  exceptions: { id: string; input: ExceptionInput }[]
  blocks: { id: string; input: BlockInput }[]
  settings: SettingsInput
}

function nowStamp() {
  return new Date().toISOString()
}

function db() {
  assertCasaDataTarget()
  return getDb()
}

function casaCollection(name: CasaCollection) {
  assertCasaDataTarget()
  return db().collection("branches").doc("casa-piu").collection(requireCasaCollection(name))
}

function withFixture<T extends object>(input: T, createdAt: string, updatedAt: string) {
  return { ...input, fixture: true as const, purpose: "test" as const, createdAt, updatedAt }
}

async function readCasaCoordination(tx: Transaction) {
  const ref = casaDocumentRef("coordination", casaOperationsCoordinationId)
  const snap = await tx.get(ref)
  const revision = snap.exists && typeof snap.data()?.revision === "number" ? snap.data()?.revision : 0
  return { ref, revision }
}

const casaOperationsCoordinationId = "operations" as const

function writeCasaCoordination(tx: Transaction, state: { ref: DocumentReference; revision: number }, stamp: string) {
  tx.set(state.ref, { fixture: true, purpose: "test", scope: "operations", revision: state.revision + 1, updatedAt: stamp })
}

async function readCasaDayCoordination(tx: Transaction, date: string) {
  const visit = requireVisitDate(date)
  const ref = casaDocumentRef("coordination", visit)
  const snap = await tx.get(ref)
  const revision = snap.exists && typeof snap.data()?.revision === "number" ? snap.data()?.revision : 0
  return { ref, revision }
}

function writeCasaDayCoordination(tx: Transaction, state: { ref: DocumentReference; revision: number }, stamp: string) {
  tx.set(state.ref, { fixture: true, purpose: "test", scope: "day", revision: state.revision + 1, updatedAt: stamp })
}

async function assertOccupancy(tx: Transaction, change: Parameters<typeof casaConfigChangeConflicts>[1]) {
  const snap = await tx.get(casaCollection("reservationDays").orderBy(FieldPath.documentId()).limit(60))
  const occupations: CasaOccupation[] = []
  for (const item of snap.docs) {
    const parsed = readCasaDay(item.id, item.data())
    for (const occupation of parsed.occupations) occupations.push({ ...occupation, date: item.id })
  }
  if (casaConfigChangeConflicts(occupations, change, new Date())) throw new CasaDataError("conflict", "occupancy")
}

async function listDocuments<T>(name: CasaCollection, parse: (data: unknown) => T, tx?: Transaction) {
  const query = casaCollection(name).orderBy(FieldPath.documentId()).limit(casaOperationLimits.documents)
  const snap = tx ? await tx.get(query) : await query.get()
  if (snap.size >= casaOperationLimits.documents) throw new CasaDataError("invalid-document")
  return snap.docs.map((item) => ({ id: requireDocumentId(item.id), data: parse(item.data()) }))
}

async function readGraph(tx?: Transaction): Promise<CasaOperationsGraph> {
  const settingsSnap = tx
    ? await tx.get(casaDocumentRef("settings", "operations"))
    : await casaDocumentRef("settings", "operations").get()
  return {
    zones: await listDocuments("zones", parseCasaOperationalZone, tx),
    tables: await listDocuments("tables", parseCasaOperationalTable, tx),
    combinations: await listDocuments("combinations", parseCasaOperationalCombination, tx),
    exceptions: await listDocuments("exceptions", parseCasaOperationalException, tx),
    blocks: await listDocuments("blocks", parseCasaOperationalBlock, tx),
    settings: settingsSnap.exists ? readCasaOperationsSettings(settingsSnap.data()) : null,
  }
}

async function readCasaOperations() {
  const graph = await readGraph()
  return {
    graph,
    readiness: assessCasaOperations(graph, casaBranchSnapshot().status !== "active"),
  }
}

async function createCasaZone(id: string, input: ZoneInput, gate?: CasaWriteGate) {
  const documentId = requireDocumentId(id)
  const stamp = nowStamp()
  const parsed = parseCasaOperationalZone(withFixture(input, stamp, stamp))
  await db().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const coordination = await readCasaCoordination(tx)
    tx.create(casaDocumentRef("zones", documentId), parsed)
    writeCasaCoordination(tx, coordination, stamp)
  })
  return documentId
}

async function updateCasaZone(id: string, patch: Partial<ZoneInput>, gate?: CasaWriteGate) {
  const documentId = requireDocumentId(id)
  await db().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const coordination = await readCasaCoordination(tx)
    const ref = casaDocumentRef("zones", documentId)
    const current = await tx.get(ref)
    if (!current.exists) throw new CasaDataError("invalid-document")
    const { createdAt } = parseCasaOperationalZone(current.data())
    const next = parseCasaOperationalZone(withFixture({ ...parseCasaOperationalZone(current.data()), ...patch }, createdAt, nowStamp()))
    if (next.status !== "active") {
      const tables = await tx.get(casaCollection("tables").where("zoneId", "==", documentId).limit(casaOperationLimits.documents))
      if (tables.docs.some((item) => parseCasaOperationalTable(item.data()).active)) throw new CasaDataError("invalid-document")
      const combinations = await tx.get(casaCollection("combinations").where("zoneId", "==", documentId).limit(casaOperationLimits.documents))
      if (combinations.docs.some((item) => parseCasaOperationalCombination(item.data()).active)) throw new CasaDataError("invalid-document")
      await assertOccupancy(tx, { kind: "zone-off", zoneId: documentId })
    }
    tx.set(ref, next)
    writeCasaCoordination(tx, coordination, next.updatedAt)
  })
  return documentId
}

async function createCasaTable(id: string, input: TableInput, gate?: CasaWriteGate) {
  const documentId = requireDocumentId(id)
  requireDocumentId(input.zoneId)
  await db().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const coordination = await readCasaCoordination(tx)
    const zone = await tx.get(casaDocumentRef("zones", input.zoneId))
    if (!zone.exists) throw new CasaDataError("invalid-document")
    const parsedZone = parseCasaOperationalZone(zone.data())
    const parsed = parseCasaOperationalTable(withFixture(input, nowStamp(), nowStamp()))
    if (parsed.active && parsedZone.status !== "active") throw new CasaDataError("invalid-document")
    tx.create(casaDocumentRef("tables", documentId), parsed)
    writeCasaCoordination(tx, coordination, parsed.updatedAt)
  })
  return documentId
}

async function updateCasaTable(id: string, patch: Partial<TableInput>, gate?: CasaWriteGate) {
  const documentId = requireDocumentId(id)
  await db().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const coordination = await readCasaCoordination(tx)
    const ref = casaDocumentRef("tables", documentId)
    const currentSnap = await tx.get(ref)
    if (!currentSnap.exists) throw new CasaDataError("invalid-document")
    const current = parseCasaOperationalTable(currentSnap.data())
    const zoneId = patch.zoneId ?? current.zoneId
    const zone = await tx.get(casaDocumentRef("zones", zoneId))
    if (!zone.exists) throw new CasaDataError("invalid-document")
    const next = parseCasaOperationalTable(withFixture({ ...current, ...patch, zoneId }, current.createdAt, nowStamp()))
    if (next.active && parseCasaOperationalZone(zone.data()).status !== "active") throw new CasaDataError("invalid-document")
    const combinations = await tx.get(casaCollection("combinations").limit(casaOperationLimits.documents))
    const linked = combinations.docs.some((item) => {
      const combination = parseCasaOperationalCombination(item.data())
      return combination.active && combination.tableIds.includes(documentId)
    })
    if (linked && (next.zoneId !== current.zoneId || !next.active || !next.combinable)) throw new CasaDataError("invalid-document")
    if (!next.active || next.zoneId !== current.zoneId) await assertOccupancy(tx, { kind: "table-off", tableId: documentId })
    if (next.seatsMax < current.seatsMax) await assertOccupancy(tx, { kind: "seats", tableId: documentId, seatsMax: next.seatsMax })
    tx.set(ref, next)
    writeCasaCoordination(tx, coordination, next.updatedAt)
  })
  return documentId
}

async function createCasaCombination(id: string, input: CombinationInput, gate?: CasaWriteGate) {
  const documentId = requireDocumentId(id)
  await db().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const coordination = await readCasaCoordination(tx)
    const zone = await tx.get(casaDocumentRef("zones", input.zoneId))
    if (!zone.exists) throw new CasaDataError("invalid-document")
    for (const tableId of input.tableIds) {
      const table = await tx.get(casaDocumentRef("tables", tableId))
      if (!table.exists) throw new CasaDataError("invalid-document")
      const parsed = parseCasaOperationalTable(table.data())
      if (parsed.zoneId !== input.zoneId || !parsed.active || !parsed.combinable) throw new CasaDataError("invalid-document")
    }
    const existing = await tx.get(casaCollection("combinations").orderBy(FieldPath.documentId()).limit(casaOperationLimits.documents))
    const overlaps = existing.docs.some((item) => {
      const combination = parseCasaOperationalCombination(item.data())
      return combination.active && combination.tableIds.some((tableId) => input.tableIds.includes(tableId))
    })
    if (overlaps) throw new CasaDataError("invalid-document")
    const parsed = parseCasaOperationalCombination(withFixture(input, nowStamp(), nowStamp()))
    tx.create(casaDocumentRef("combinations", documentId), parsed)
    writeCasaCoordination(tx, coordination, parsed.updatedAt)
  })
  return documentId
}

async function updateCasaCombination(id: string, patch: Partial<CombinationInput>, gate?: CasaWriteGate) {
  const documentId = requireDocumentId(id)
  await db().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const coordination = await readCasaCoordination(tx)
    const ref = casaDocumentRef("combinations", documentId)
    const currentSnap = await tx.get(ref)
    if (!currentSnap.exists) throw new CasaDataError("invalid-document")
    const current = parseCasaOperationalCombination(currentSnap.data())
    const next = parseCasaOperationalCombination(withFixture({ ...current, ...patch }, current.createdAt, nowStamp()))
    const zone = await tx.get(casaDocumentRef("zones", next.zoneId))
    if (!zone.exists) throw new CasaDataError("invalid-document")
    for (const tableId of next.tableIds) {
      const table = await tx.get(casaDocumentRef("tables", tableId))
      if (!table.exists) throw new CasaDataError("invalid-document")
      const parsed = parseCasaOperationalTable(table.data())
      if (parsed.zoneId !== next.zoneId || !parsed.combinable || !parsed.active) throw new CasaDataError("invalid-document")
    }
    const existing = await tx.get(casaCollection("combinations").orderBy(FieldPath.documentId()).limit(casaOperationLimits.documents))
    const overlaps = existing.docs.some((item) => {
      if (item.id === documentId) return false
      const combination = parseCasaOperationalCombination(item.data())
      return combination.active && next.active && combination.tableIds.some((tableId) => next.tableIds.includes(tableId))
    })
    if (overlaps) throw new CasaDataError("invalid-document")
    const tablesChanged = !next.active || next.tableIds.join(",") !== current.tableIds.join(",")
    if (tablesChanged) {
      const days = await tx.get(casaCollection("reservationDays").orderBy(FieldPath.documentId()).limit(60))
      for (const item of days.docs) {
        for (const occupation of liveOccupations(readCasaDay(item.id, item.data()).occupations, new Date())) {
          const shared = occupation.tableIds.filter((tableId) => current.tableIds.includes(tableId))
          if (shared.length >= 2) throw new CasaDataError("conflict", "occupancy")
        }
      }
    }
    tx.set(ref, next)
    writeCasaCoordination(tx, coordination, next.updatedAt)
  })
  return documentId
}

async function saveCasaOperationsSettings(input: SettingsInput, gate?: CasaWriteGate) {
  await db().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const coordination = await readCasaCoordination(tx)
    const graph = await readGraph(tx)
    const current = graph.settings
    const stamp = nowStamp()
    const settings = parseCasaOperationsSettings(
      withFixture({ ...input, onlineReservations: false }, current?.createdAt ?? stamp, stamp),
    )
    const nextGraph = { ...graph, settings }
    if (validateCasaOperations(nextGraph).length > 0) throw new CasaDataError("invalid-document")
    if (settings.capacity.onlineCovers !== null) {
      await assertOccupancy(tx, { kind: "online", onlineCovers: settings.capacity.onlineCovers })
    }
    const days = await tx.get(casaCollection("reservationDays").orderBy(FieldPath.documentId()).limit(60))
    for (const item of days.docs) {
      const resolved = resolveCasaDay(item.id, nextGraph)
      for (const occupation of liveOccupations(readCasaDay(item.id, item.data()).occupations, new Date())) {
        const fits =
          resolved !== null &&
          !resolved.closed &&
          !resolved.privateEvent &&
          resolved.reservations.some((window) => {
            const start = clockToMinutes(window.opensAt)
            const end = clockToMinutes(window.closesAt)
            return start <= occupation.startMin && occupation.endMin <= end
          })
        if (!fits) throw new CasaDataError("conflict", "occupancy")
      }
    }
    tx.set(casaDocumentRef("settings", "operations"), settings)
    writeCasaCoordination(tx, coordination, stamp)
  })
  return "branches/casa-piu/settings/operations"
}

async function createCasaException(id: string, input: ExceptionInput, gate?: CasaWriteGate) {
  const documentId = requireDocumentId(id)
  const parsed = parseCasaOperationalException(withFixture(input, nowStamp(), nowStamp()))
  await db().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const coordination = await readCasaCoordination(tx)
    const graph = await readGraph(tx)
    if (validateCasaOperations({ ...graph, exceptions: [...graph.exceptions, { id: documentId, data: parsed }] }).length > 0) {
      throw new CasaDataError("invalid-document")
    }
    if (parsed.active && (parsed.kind === "closed" || parsed.kind === "private")) {
      await assertOccupancy(tx, { kind: "close-day", date: parsed.date })
    }
    tx.create(casaDocumentRef("exceptions", documentId), parsed)
    writeCasaCoordination(tx, coordination, parsed.updatedAt)
  })
  return documentId
}

async function createCasaBlock(id: string, input: BlockInput, gate?: CasaWriteGate) {
  const documentId = requireDocumentId(id)
  const parsed = parseCasaOperationalBlock(withFixture(input, nowStamp(), nowStamp()))
  await db().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const coordination = await readCasaCoordination(tx)
    const graph = await readGraph(tx)
    if (validateCasaOperations({ ...graph, blocks: [...graph.blocks, { id: documentId, data: parsed }] }).length > 0) {
      throw new CasaDataError("invalid-document")
    }
    if (parsed.active) {
      await assertOccupancy(tx, {
        kind: "block",
        date: parsed.date,
        scope: parsed.scope,
        targetId: parsed.targetId,
        startMin: parsed.startsAt ? clockToMinutes(parsed.startsAt) : null,
        endMin: parsed.endsAt ? clockToMinutes(parsed.endsAt) : null,
      })
    }
    tx.create(casaDocumentRef("blocks", documentId), parsed)
    writeCasaCoordination(tx, coordination, parsed.updatedAt)
  })
  return documentId
}

/**
 * Valida el paquete completo y recién entonces escribe.
 * Un paquete inválido no abre la transacción, así que no deja documentos a medias.
 */
async function commitCasaOperations(bundle: CasaOperationsBundle, gate?: CasaWriteGate) {
  const groups = [bundle.zones, bundle.tables, bundle.combinations, bundle.exceptions, bundle.blocks]
  for (const group of groups) {
    for (const item of group) requireDocumentId(item.id)
    if (new Set(group.map((item) => item.id)).size !== group.length) throw new CasaDataError("invalid-id")
  }
  if (casaBranchSnapshot().status === "active") throw new CasaDataError("disabled")
  const stamp = nowStamp()
  const graph: CasaOperationsGraph = {
    zones: bundle.zones.map((item) => ({ id: item.id, data: parseCasaOperationalZone(withFixture(item.input, stamp, stamp)) })),
    tables: bundle.tables.map((item) => ({ id: item.id, data: parseCasaOperationalTable(withFixture(item.input, stamp, stamp)) })),
    combinations: bundle.combinations.map((item) => ({
      id: item.id,
      data: parseCasaOperationalCombination(withFixture(item.input, stamp, stamp)),
    })),
    exceptions: bundle.exceptions.map((item) => ({
      id: item.id,
      data: parseCasaOperationalException(withFixture(item.input, stamp, stamp)),
    })),
    blocks: bundle.blocks.map((item) => ({ id: item.id, data: parseCasaOperationalBlock(withFixture(item.input, stamp, stamp)) })),
    settings: parseCasaOperationsSettings(withFixture({ ...bundle.settings, onlineReservations: false }, stamp, stamp)),
  }
  if (validateCasaOperations(graph).length > 0) throw new CasaDataError("invalid-document")
  await db().runTransaction(async (tx) => {
    if (gate) await gate(tx)
    const coordination = await readCasaCoordination(tx)
    for (const zone of graph.zones) tx.set(casaDocumentRef("zones", zone.id), zone.data)
    for (const table of graph.tables) tx.set(casaDocumentRef("tables", table.id), table.data)
    for (const combination of graph.combinations) tx.set(casaDocumentRef("combinations", combination.id), combination.data)
    for (const exception of graph.exceptions) tx.set(casaDocumentRef("exceptions", exception.id), exception.data)
    for (const block of graph.blocks) tx.set(casaDocumentRef("blocks", block.id), block.data)
    if (graph.settings) tx.set(casaDocumentRef("settings", "operations"), graph.settings)
    writeCasaCoordination(tx, coordination, stamp)
  })
  return {
    path: "branches/casa-piu/settings/operations",
    readiness: assessCasaOperations(graph, casaBranchSnapshot().status !== "active"),
  }
}

export {
  commitCasaOperations,
  createCasaBlock,
  createCasaCombination,
  createCasaException,
  createCasaTable,
  createCasaZone,
  casaOperationsCoordinationId,
  readCasaCoordination,
  readCasaDayCoordination,
  readCasaOperations,
  readGraph as readCasaOperationsGraph,
  saveCasaOperationsSettings,
  updateCasaCombination,
  updateCasaTable,
  updateCasaZone,
  writeCasaCoordination,
  writeCasaDayCoordination,
}
export type { BlockInput, CasaOperationsBundle, CombinationInput, ExceptionInput, SettingsInput, TableInput, ZoneInput }
