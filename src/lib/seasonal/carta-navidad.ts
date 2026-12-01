/** Adornos navideños en `/carta`: diciembre y primeros días de enero (hora local del navegador o servidor). */
function isCartaNavidadSeason(date: Date) {
  const month = date.getMonth()
  const day = date.getDate()
  if (month === 11) return true
  if (month === 0 && day <= 6) return true
  return false
}

export { isCartaNavidadSeason }