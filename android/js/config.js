/* Proyecto de Supabase (Project Settings -> API). La clave "anon" es pública por diseño: la protección de los datos la dan
   las políticas RLS de supabase/schema.sql. Si url o anonKey quedan vacíos, las cuentas se desactivan y Aurora funciona
   como antes (la clave de Groq se pega en Ajustes y se guarda solo en el dispositivo). */
export const SUPABASE = { url: '', anonKey: '' };
export const cuentasActivas = () => !!(SUPABASE.url && SUPABASE.anonKey);
