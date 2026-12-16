-- Perfil de cada usuario de Aurora. Ejecutar una vez en Supabase: SQL Editor -> New query -> Run.
create table if not exists public.perfiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  nombre     text,
  groq_key   text,          -- clave de Groq del usuario (solo él puede leerla, ver políticas)
  modelo     text,
  voz        text,
  updated_at timestamptz not null default now()
);

alter table public.perfiles enable row level security;

-- Cada usuario ve y modifica únicamente su propia fila.
create policy "perfil: leer el propio"      on public.perfiles for select using (auth.uid() = id);
create policy "perfil: crear el propio"     on public.perfiles for insert with check (auth.uid() = id);
create policy "perfil: modificar el propio" on public.perfiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "perfil: borrar el propio"    on public.perfiles for delete using (auth.uid() = id);
