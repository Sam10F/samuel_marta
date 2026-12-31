const sections: Record<string, string> = {
  '/informacion-util': '/#ceremonia',
  '/informacion-util/banquete': '/#banquete',
  '/informacion-util/hoteles': '/#informacion-util',
  '/musica': '/#musica',
}

export default defineEventHandler((event) => {
  const pathname = getRequestURL(event).pathname
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const target = sections[path]
  if (!target) return
  setResponseHeader(event, 'cache-control', 'no-store')
  return sendRedirect(event, target, 302)
})
