/**
 * Deterministic, reversible Mermaid-safe node ID encoding.
 *
 * Mermaid flowchart node IDs must match an alphanumeric pattern and Mermaid
 * sanitizes unknown characters, so we cannot use raw package names like
 * `@deepseek-ai/dsh-session` directly. We encode each original node ID into a
 * short, stable, Mermaid-safe token and expose a reverse map that the client
 * uses to translate clicked SVG element IDs back into the original node ID.
 *
 * Encoding scheme: a prefix `n` followed by a deterministic FNV-1a 32-bit hash
 * of the original id, rendered in base36. This is collision-resistant for the
 * graph sizes we produce (fewer than 500 nodes) and, more importantly, fully
 * deterministic — the same original ID always maps to the same Mermaid ID,
 * which is what makes click-to-lookup reliable.
 */

const PREFIX = 'n'

/**
 * Encode an arbitrary string ID into a Mermaid-safe node identifier.
 * @param id - original graph node id (package name, concept name, etc.)
 * @returns Mermaid-safe identifier, e.g. `n1a2b3c4d`.
 */
export function mermaidId(id: string): string {
  return PREFIX + fnv1a32(id).toString(36)
}

/**
 * Build a reverse lookup table from Mermaid ID → original node ID for a set of
 * nodes. Used by the client to resolve which graph node a clicked SVG element
 * corresponds to, without having to reverse the hash.
 * @param ids - iterable of original node IDs.
 * @returns map whose keys are the Mermaid IDs and values are the originals.
 */
export function buildMermaidIdMap(ids: Iterable<string>): ReadonlyMap<string, string> {
  const map = new Map<string, string>()
  for (const id of ids) {
    map.set(mermaidId(id), id)
  }
  return map
}

/**
 * Extract the Mermaid node ID from a rendered SVG element ID.
 *
 * Mermaid builds the flowchart node DOM id as
 *   `<renderId>-flowchart-<encodedNodeId>-<N>`
 * where `<renderId>` is the id we passed to `mermaid.render()` (e.g.
 * `arch-tutor-<ts>-<rand>`) and `<N>` is an internal counter. We locate the
 * `flowchart-` marker and take the encoded id that follows it.
 *
 * @param domId - the `id` attribute of the clicked `.node` element.
 * @returns the encoded Mermaid ID, or `undefined` when the element is not a
 *          recognized Mermaid node.
 */
export function extractMermaidId(domId: string): string | undefined {
  const match = domId.match(/flowchart-([a-z0-9_]+)-\d+$/)
  if (match) return match[1]
  // Fallback: accept our known prefix directly (some Mermaid builds expose the
  // bare encoded id on inner shapes).
  if (domId.startsWith(PREFIX)) return domId
  return undefined
}

/** FNV-1a 32-bit hash (deterministic, non-cryptographic). */
function fnv1a32(input: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    // 32-bit FNV prime multiplication with unsigned shift.
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}
