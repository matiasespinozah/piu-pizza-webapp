const credentialCookie = "piu_casa_demo_credential"
const tokenCookie = "piu_casa_demo_token"
const maxAgeSeconds = 60 * 60 * 24 * 45

function isDemoCredential(value: string) {
  return /^[a-f0-9]{64}$/.test(value)
}

function isDemoToken(value: string) {
  return /^[a-f0-9]{64}$/.test(value)
}

export { credentialCookie, isDemoCredential, isDemoToken, maxAgeSeconds, tokenCookie }