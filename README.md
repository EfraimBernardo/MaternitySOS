# MATERNITY SOS — Sistema Web de Gestão Hospitalar para o Atendimento de Urgências Obstétricas
**Estudo de Caso: Clínica Sagrada Esperança (Zango 2, Município de Viana, Luanda, Angola)**
**Curso de Informática de Gestão | IPAS N.º 3051 Zango Zero | Grupo 03 | 2026/2027**

A plataforma **MATERNITY SOS** é um Sistema Web de Gestão Hospitalar focado no atendimento de urgências obstétricas com **Call Center integrado**, estruturado para otimizar o percurso completo da gestante desde a solicitação/acolhimento até à alta clínica.

---

## 1. Alinhamento com o Trabalho de Fim de Curso (TCC)

- **Delimitação Temática:** Sistema Web de gestão hospitalar com Call Center integrado para urgências obstétricas (não abrange outras especialidades médicas nem aplicação móvel).
  - **Triagem Obstétrica por 5 Cores:**
    1. **Vermelho — Emergente:** Atendimento imediato (risco de vida).
    2. **Laranja — Muito Urgente:** Atendimento em até 10 minutos.
    3. **Amarelo — Urgente:** Atendimento em até 60 minutos.
    4. **Verde — Pouco Urgente:** Atendimento em até 120 minutos.
    5. **Azul — Não Urgente:** Atendimento programado.
  - **Gestão da Paciente da Admissão até à Alta:** Sinais Vitais (com alerta automático crítico), Exames Clínicos/Laboratoriais, Prescrição e Administração de Medicamentos, Stock de Farmácia e Banco de Sangue, Alocação e Libertação de Leitos, Alertas Automáticos Multi-Equipa (Obstetrícia, Anestesia, Pediatria/Neonatologia) e Relatórios Estatísticos.
- **Delimitação Espacial:** Clínica Sagrada Esperança, localizada no Zango 2, Município de Viana, Província de Luanda, Angola (incluindo mapeamento das zonas Zango 0, 1, 2, 3, 4, 5, Estalagem e Calumbo).
- **Delimitação Temporal:** Ano letivo 2026/2027 (Novembro de 2026 a Fevereiro de 2027).
- **Delimitação Populacional:** Médicos Obstetras, Enfermeiras, Parteiras, Técnicos de Triagem, Operadores do Call Center, Gestão/Administração e Gestantes em situação de urgência.

---

## 2. Perfis de Acesso (Demonstração)

Palavra-passe padrão dos utilizadores de demonstração: `mamasalva123`

| # | Perfil | Nome | Email | Papel no Estudo de Caso |
|---|---|---|---|---|
| 1 | **Grávida** | Esperança Manuel (36 sem.) | `gravida@maternitysos.ao` | Portal Web da Gestante, pré-natal, alergias e socorro |
| 2 | **Acompanhante** | Domingos Sebastião | `cidadao@maternitysos.ao` | Pedido solidário sem acesso ao histórico clínico confidencial |
| 3 | **Operador Call Center** | Teresa Neto | `operador@maternitysos.ao` | Call Center integrado, orientação imediata, triagem 5 cores e aviso prévio |
| 4 | **Supervisor / Obstetra Chefe** | Dr. Rui Kapapelo | `supervisor@maternitysos.ao` | Alertas automáticos, zonas de Viana/Zango e regulação |
| 5 | **Equipa de Resgate** | Enf. Mateus Kipupa | `equipa@maternitysos.ao` | Viatura da clínica, deslocamento e apoio no terreno |
| 6 | **Equipa Clínica / Maternidade** | Dra. Luísa Faria | `maternidade@maternitysos.ao` | Admissão, Leitos, Sinais Vitais, Exames, Medicamentos, Farmácia e Alta |
| 7 | **Administrador** | Eng. Amílcar Cabral | `admin@maternitysos.ao` | Relatórios estatísticos, utilizadores, zonas e auditoria |

---

## 3. Banco de Dados PostgreSQL e pgAdmin 4

Configuração local ativa no Windows (`PostgreSQL 19`):
- **Host:** `localhost` | **Porta:** `5432`
- **Base de Dados:** `mamasalva`
- **Utilizador:** `postgres` (e `mamasalva_user`) | **Palavra-passe:** `Programator123`

Para recriar a estrutura e os dados de demonstração via terminal:
```powershell
psql -U postgres -h localhost -p 5432 -d mamasalva -f database/schema.sql
psql -U postgres -h localhost -p 5432 -d mamasalva -f database/seed.sql
```

---

## 4. Execução do Sistema

```powershell
# Terminal 1 — Backend (http://localhost:5000)
cd backend
npm start

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```
