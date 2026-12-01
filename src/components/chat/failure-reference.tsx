/** What a failure is looked up by (DESIGN 12). */
export const referenceText = (requestId: string) => `Reference: ${requestId}`

/** The request id of a failure, small, under what is said about it. Nothing without one. */
export function FailureReference({ id }: { id: string | null }) {
  return id && <p className="failure-reference">{referenceText(id)}</p>
}
