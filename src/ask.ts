// The one place the "Still have a question?" section talks to an AI model.
//
// Set VITE_ASK_ENDPOINT (in a .env file or your host's settings) to a URL that
// accepts POST {"question": "..."} and replies {"answer": "..."}. Run the model
// call on that server: an API key in this site's code would be visible to
// every visitor.

const endpoint: string = import.meta.env.VITE_ASK_ENDPOINT ?? ''

export class AskNotConfiguredError extends Error {}

export async function askQuestion(question: string): Promise<string> {
  if (!endpoint) throw new AskNotConfiguredError('VITE_ASK_ENDPOINT is not set')
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
  })
  if (!response.ok) throw new Error(`Answer request failed with ${response.status}`)
  const data: unknown = await response.json()
  const answer = (data as { answer?: unknown } | null)?.answer
  if (typeof answer !== 'string' || !answer.trim()) throw new Error('Answer missing from response')
  return answer.trim()
}
