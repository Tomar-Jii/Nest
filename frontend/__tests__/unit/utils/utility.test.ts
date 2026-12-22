import { fetchCsrfToken } from 'server/fetchCsrfToken'
import { getCsrfToken } from 'utils/utility'

jest.mock('server/fetchCsrfToken', () => ({
  fetchCsrfToken: jest.fn(() => Promise.resolve('abc123')),
}))

describe('utility tests', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    Object.defineProperty(document, 'cookie', {
      writable: true,
      value: '',
    })
  })

  test('returns CSRF token when it exists in cookies', async () => {
    document.cookie = 'csrftoken=abc123; otherkey=xyz789'
    const result = await getCsrfToken()
    expect(result).toBe('abc123')
  })

  test('returns new token when no cookies are present', async () => {
    document.cookie = ''
    const result = await getCsrfToken()
    expect(result).toBe('abc123')
  })

  test('returns new csrftoken when csrftoken cookie is not present', async () => {
    document.cookie = 'someid=xyz789; othercookie=123'
    const result = await getCsrfToken()
    expect(result).toBe('abc123')
  })

  test('returns first csrftoken value when multiple cookies exist', async () => {
    document.cookie = 'csrftoken=first; csrftoken=second; otherid=xyz789'
    const result = await getCsrfToken()
    expect(result).toBe('first')
  })

  test('handles cookie with no value', async () => {
    document.cookie = 'csrftoken=; otherid=xyz789'
    const result = await getCsrfToken()
    expect(result).toBe('abc123')
  })

  test('handles malformed cookie string', async () => {
    document.cookie = 'csrftoken; otherid=xyz789'
    const result = await getCsrfToken()
    expect(result).toBe('abc123')
  })

  test('deduplicates concurrent fetchCsrfToken calls', async () => {
    const mockedFetch = fetchCsrfToken as jest.MockedFunction<typeof fetchCsrfToken>
    let resolveToken!: (value: string) => void
    mockedFetch.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          resolveToken = resolve
        })
    )

    const p1 = getCsrfToken()
    const p2 = getCsrfToken()
    resolveToken('shared-token')

    const [t1, t2] = await Promise.all([p1, p2])
    expect(t1).toBe('shared-token')
    expect(t2).toBe('shared-token')
    expect(mockedFetch).toHaveBeenCalledTimes(1)
  })

  test('resets in-flight cache after fetchCsrfToken resolves', async () => {
    const mockedFetch = fetchCsrfToken as jest.MockedFunction<typeof fetchCsrfToken>
    mockedFetch.mockResolvedValueOnce('token-1').mockResolvedValueOnce('token-2')

    const t1 = await getCsrfToken()
    const t2 = await getCsrfToken()

    expect(t1).toBe('token-1')
    expect(t2).toBe('token-2')
    expect(mockedFetch).toHaveBeenCalledTimes(2)
  })

  test('resets in-flight cache after fetchCsrfToken rejects', async () => {
    const mockedFetch = fetchCsrfToken as jest.MockedFunction<typeof fetchCsrfToken>
    mockedFetch
      .mockRejectedValueOnce(new Error('network error'))
      .mockResolvedValueOnce('recovered-token')

    await expect(getCsrfToken()).rejects.toThrow('network error')
    const recovered = await getCsrfToken()

    expect(recovered).toBe('recovered-token')
    expect(mockedFetch).toHaveBeenCalledTimes(2)
  })
})
