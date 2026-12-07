function casaTrackingHref(token: string) {
  return `/casa/reservas/estado#${encodeURIComponent(token)}`
}

export { casaTrackingHref }