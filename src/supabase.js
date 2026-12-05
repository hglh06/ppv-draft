import { createClient } from "@supabase/supabase-js"

// Los correos de recuperacion apuntaban a "/#login" y Supabase les pegaba los datos de la sesion despues:
// "/#login#access_token=...&type=recovery". Con dos "#" la libreria no encuentra el token y al guardar la
// contrasena sale "Auth session missing!". Se limpia la URL antes de crear el cliente (sirve para los correos
// que ya se mandaron).
try {
  const m = location.hash.match(/^#[^#=&]*#(.+)$/)
  if (m && /access_token=|error_code=|error=/.test(m[1])) history.replaceState(null, "", location.pathname + location.search + "#" + m[1])
} catch (e) { }

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(url, key)

// Trae todas las filas de una consulta (PostgREST corta en 1000 por pagina)
export async function fetchAll(build, size = 1000) {
  const out = []
  for (let from = 0; ; from += size) {
    const { data, error } = await build().range(from, from + size - 1)
    if (error) throw error
    out.push(...(data || []))
    if (!data || data.length < size) break
  }
  return out
}

export async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw new Error(error.message)
  return data
}
