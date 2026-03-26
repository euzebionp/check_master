-- ==========================================
-- SCRIPT DE INICIALIZAÇÃO DO SUPABASE
-- Execute isso no SQL Editor do Supabase
-- ==========================================

-- 1. Criação das Tabelas
CREATE TABLE IF NOT EXISTS public.users (
    id SERIAL PRIMARY KEY,
    nome TEXT NOT NULL,
    cpf TEXT UNIQUE NOT NULL,
    cnh_numero TEXT,
    cnh_categoria TEXT,
    role TEXT NOT NULL,
    status BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.vehicles (
    id SERIAL PRIMARY KEY,
    placa TEXT UNIQUE NOT NULL,
    frota TEXT,
    marca TEXT,
    tipo TEXT NOT NULL,
    status BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.inspections (
    id TEXT PRIMARY KEY,
    driver_cpf TEXT,
    driver_name TEXT,
    hora TIMESTAMP WITH TIME ZONE,
    veiculo_placa TEXT,
    tipo_veiculo TEXT,
    status_final INTEGER,
    items JSONB,
    signature TEXT,
    gps TEXT,
    sync TEXT
);

-- 2. Políticas de Segurança (RLS - Permissões Públicas Iniciais para o MVP)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inspections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Acesso público a usuarios" ON public.users FOR ALL USING (true);
CREATE POLICY "Acesso público a veiculos" ON public.vehicles FOR ALL USING (true);
CREATE POLICY "Acesso público a inspecoes" ON public.inspections FOR ALL USING (true);

-- 3. Seed Data (Dados Iniciais)
INSERT INTO public.users (nome, cpf, role, status) 
VALUES 
('Administrador', 'admin', 'Master', true),
('João Motorista', 'motorista', 'Motorista', true) 
ON CONFLICT (cpf) DO NOTHING;

INSERT INTO public.vehicles (placa, frota, marca, tipo, status) 
VALUES 
('ABC-1234', 'F-001', 'Fiat Uno', 'Leve', true),
('XYZ-9999', 'C-101', 'Volvo FH', 'Pesado', true)
ON CONFLICT (placa) DO NOTHING;

-- 4. Opcional: Bucket do Storage para as fotos (Substituição futura do Base64)
-- INSERT INTO storage.buckets (id, name, public) VALUES ('inspections-photos', 'inspections-photos', true);
