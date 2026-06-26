import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const runtimeDir = process.env.GAME_RUNTIME_DIR || (process.pkg ? dirname(process.execPath) : __dirname);
const publicDir = join(__dirname, "public");
const saveDir = join(runtimeDir, "saves");
const onlineMirrorExecutableName = "OnzeManagerOnlineTest.exe";
const preferredPort = Number(process.env.PORT || 4178);
let activePort = preferredPort;

const rooms = new Map();
const ONLINE_WINDOW_MS = 45_000;
const MIN_PHASE_SECONDS = 1;
const MAX_PHASE_SECONDS = 3600;
const aiCoachNames = ["Marcelo Rocha", "Renato Alencar", "Helena Duarte", "Victor Nunes", "Luiza Prado", "Caio Ferraz"];
const defaultTimings = {
  setupSeconds: 90,
  goalSeconds: 45,
  planningSeconds: 120,
  halftimeSeconds: 30,
  resultsSeconds: 60,
  tacticalPauseSeconds: 30,
  marketSeconds: 180,
  transferWindowCount: 3,
  pauseCount: 3,
  matchSpeed: "normal"
};
const matchSpeeds = {
  slow: { label: "Lento", seconds: 60 },
  normal: { label: "Normal", seconds: 40 },
  fast: { label: "Rapido", seconds: 30 },
  ultra: { label: "Ultra rapido", seconds: 20 }
};
const STARTING_CASH_MILLIONS = 4;
const ROUND_PAYROLL_FRACTION = 0.25;
const FORCE_SYSTEM_VERSION = 2;
const MAX_SUBSTITUTIONS = 5;
const MAX_SUBSTITUTION_WINDOWS = 3;
const MATCH_BENCH_SIZE = 12;
const prizeMoneyByDivision = {
  A: [8, 4],
  B: [4, 2],
  C: [2, 1],
  D: [1, 0.5]
};
const SERIE_C_FIRST_PHASE_ROUNDS = 19;
const SERIE_C_RELEGATED = 4;
const SERIE_D_GROUP_SIZE = 6;
const SERIE_D_GROUP_ROUNDS = (SERIE_D_GROUP_SIZE - 1) * 2;
const SERIE_D_PROMOTED = 4;
const SERIE_D_TARGET_TEAMS = 96;
const SERIE_D_STATE_QUALIFIER_TARGET = 64;
const SERIE_D_RETURNING_QUALIFIER_TARGET = 28;
const COPA_BRASIL_TARGET_TEAMS = 126;
const COPA_BRASIL_SPECIAL_ENTRANTS = 4;
const COPA_NORDESTE_TEAM_COUNT = 20;
const COPA_NORDESTE_GROUP_COUNT = 4;
const COPA_VERDE_TEAM_COUNT = 24;
const COPA_VERDE_GROUP_COUNT = 4;
const editorDataFile = join(runtimeDir, "editor-data.json");
const serieDGroupLabels2026 = [
  { id: "D1", name: "Grupo A1", teams: ["Nacional-AM", "Manaus-AM", "Manauara-AM", "GAS-RR", "Monte Roraima-RR", "Sao Raimundo-RR"] },
  { id: "D2", name: "Grupo A2", teams: ["Independencia-AC", "Galvez-AC", "Humaita-AC", "Porto Velho-RO", "Guapore-RO", "Araguaina-TO"] },
  { id: "D3", name: "Grupo A3", teams: ["Gama-DF", "Brasiliense-DF", "Luverdense-MT", "Primavera-MT", "Inhumas-GO", "Aparecidense-GO"] },
  { id: "D4", name: "Grupo A4", teams: ["Capital-DF", "Ceilandia-DF", "Mixto-MT", "Operario-MT", "Uniao-MT", "Goiatuba-GO"] },
  { id: "D5", name: "Grupo A5", teams: ["Trem-AP", "Oratorio-AP", "Tuna Luso-PA", "Aguia de Maraba-PA", "Tocantinopolis-TO", "Imperatriz-MA"] },
  { id: "D6", name: "Grupo A6", teams: ["Sampaio Correa-MA", "Moto Club-MA", "IAPE-MA", "Maracana-CE", "Iguatu-CE", "Parnahyba-PI"] },
  { id: "D7", name: "Grupo A7", teams: ["Ferroviario-CE", "Tirol-CE", "Atletico-CE", "Altos-PI", "Piaui-PI", "Fluminense-PI"] },
  { id: "D8", name: "Grupo A8", teams: ["ABC-RN", "America-RN", "Laguna-RN", "Sousa-PB", "Maguary-PE", "Central-PE"] },
  { id: "D9", name: "Grupo A9", teams: ["Retro-PE", "Decisao-PE", "Serra Branca-PB", "Treze-PB", "Lagarto-SE", "Sergipe-SE"] },
  { id: "D10", name: "Grupo A10", teams: ["ASA-AL", "CSA-AL", "CSE-AL", "Jacuipense-BA", "Atletico-BA", "Juazeirense-BA"] },
  { id: "D11", name: "Grupo A11", teams: ["Uberlandia-MG", "Betim-MG", "CRAC-GO", "ABECAT-GO", "Operario-MS", "Ivinhema-MS"] },
  { id: "D12", name: "Grupo A12", teams: ["Porto-BA", "Rio Branco-ES", "Vitoria-ES", "Real Noroeste-ES", "Tombense-MG", "Democrata GV-MG"] },
  { id: "D13", name: "Grupo A13", teams: ["Madureira-RJ", "Portuguesa-RJ", "America-RJ", "Portuguesa-SP", "Agua Santa-SP", "Pouso Alegre-MG"] },
  { id: "D14", name: "Grupo A14", teams: ["Nova Iguacu-RJ", "Sampaio Correa-RJ", "Marica-RJ", "XV de Piracicaba-SP", "Noroeste-SP", "Velo Clube-SP"] },
  { id: "D15", name: "Grupo A15", teams: ["Cianorte-PR", "FC Cascavel-PR", "Santa Catarina-SC", "Joinville-SC", "Guarany de Bage-RS", "Sao Luiz-RS"] },
  { id: "D16", name: "Grupo A16", teams: ["Blumenau-SC", "Marcilio Dias-SC", "Sao Joseense-PR", "Azuriz-PR", "Sao Jose-RS", "Brasil-RS"] }
];
const stateChampionshipFormats = {
  AC: { name: "Acreano", topDivision: "Serie A", secondDivision: "", serieAClubs: 8, serieBClubs: 0, qualifiers: 4, relegated: 2 },
  AL: { name: "Alagoano", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 8, serieBClubs: 8, qualifiers: 4, relegated: 2 },
  AM: { name: "Amazonense", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 8, serieBClubs: 8, qualifiers: 4, relegated: 2 },
  AP: { name: "Amapaense", topDivision: "Serie A", secondDivision: "", serieAClubs: 8, serieBClubs: 0, qualifiers: 4, relegated: 1 },
  BA: { name: "Baiano", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 10, serieBClubs: 10, qualifiers: 4, relegated: 2 },
  CE: { name: "Cearense", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 10, serieBClubs: 10, qualifiers: 4, relegated: 2 },
  DF: { name: "Candango", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 10, serieBClubs: 8, qualifiers: 4, relegated: 2 },
  ES: { name: "Capixaba", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 10, serieBClubs: 8, qualifiers: 4, relegated: 2 },
  GO: { name: "Goiano", topDivision: "Serie A", secondDivision: "Divisao de Acesso", serieAClubs: 12, serieBClubs: 10, qualifiers: 8, relegated: 2 },
  MA: { name: "Maranhense", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 8, serieBClubs: 8, qualifiers: 4, relegated: 2 },
  MG: { name: "Mineiro", topDivision: "Modulo I", secondDivision: "Modulo II", serieAClubs: 12, serieBClubs: 12, qualifiers: 8, relegated: 2 },
  MS: { name: "Sul-Mato-Grossense", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 10, serieBClubs: 8, qualifiers: 4, relegated: 2 },
  MT: { name: "Mato-Grossense", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 10, serieBClubs: 8, qualifiers: 8, relegated: 2 },
  PA: { name: "Paraense", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 12, serieBClubs: 12, qualifiers: 8, relegated: 2 },
  PB: { name: "Paraibano", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 10, serieBClubs: 10, qualifiers: 4, relegated: 2 },
  PE: { name: "Pernambucano", topDivision: "Serie A", secondDivision: "Serie A2", serieAClubs: 10, serieBClubs: 10, qualifiers: 6, relegated: 2 },
  PI: { name: "Piauiense", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 8, serieBClubs: 8, qualifiers: 4, relegated: 2 },
  PR: { name: "Paranaense", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 12, serieBClubs: 12, qualifiers: 8, relegated: 2 },
  RJ: { name: "Carioca", topDivision: "Serie A", secondDivision: "Serie A2", serieAClubs: 12, serieBClubs: 12, qualifiers: 8, relegated: 1 },
  RN: { name: "Potiguar", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 8, serieBClubs: 8, qualifiers: 4, relegated: 2 },
  RO: { name: "Rondoniense", topDivision: "Serie A", secondDivision: "", serieAClubs: 8, serieBClubs: 0, qualifiers: 4, relegated: 1 },
  RR: { name: "Roraimense", topDivision: "Serie A", secondDivision: "", serieAClubs: 8, serieBClubs: 0, qualifiers: 4, relegated: 1 },
  RS: { name: "Gaucho", topDivision: "Serie A1", secondDivision: "Serie A2", serieAClubs: 12, serieBClubs: 16, qualifiers: 8, relegated: 2 },
  SC: { name: "Catarinense", topDivision: "Serie A", secondDivision: "Serie B", serieAClubs: 12, serieBClubs: 10, qualifiers: 8, relegated: 2 },
  SE: { name: "Sergipano", topDivision: "Serie A", secondDivision: "Serie A2", serieAClubs: 10, serieBClubs: 8, qualifiers: 4, relegated: 2 },
  SP: { name: "Paulista", topDivision: "Serie A1", secondDivision: "Serie A2", serieAClubs: 16, serieBClubs: 16, qualifiers: 8, relegated: 2 },
  TO: { name: "Tocantinense", topDivision: "Serie A", secondDivision: "Segunda Divisao", serieAClubs: 8, serieBClubs: 8, qualifiers: 4, relegated: 2 }
};
const northeastUfs = new Set(["AL", "BA", "CE", "MA", "PB", "PE", "PI", "RN", "SE"]);
const copaVerdeUfs = new Set(["AC", "AM", "AP", "DF", "ES", "GO", "MT", "MS", "PA", "RO", "RR", "TO"]);
const copaSulSudesteUfs = new Set(["ES", "MG", "PR", "RJ", "RS", "SC", "SP"]);
const federationRankingUfs2026 = ["SP", "RJ", "MG", "RS", "PR", "SC", "PE", "BA", "CE", "GO", "AL", "RN", "PB", "PA", "MT", "MA", "AM", "PI", "SE", "DF", "ES", "MS", "AC", "AP", "RO", "RR", "TO"];
const copaBrasilFederationSlots2026 = new Map(federationRankingUfs2026.map((uf, index) => [
  uf,
  index < 2 ? 6 : index < 5 ? 5 : index < 14 ? 4 : 3
]));
const serieDStateSlots2026 = new Map(federationRankingUfs2026.map((uf, index) => [uf, index < 10 ? 3 : 2]));
const cityUfMap = {
  "Belo Horizonte": "MG", "Sao Joao del-Rei": "MG", "Uberlandia": "MG", "Betim": "MG", "Pouso Alegre": "MG", "Governador Valadares": "MG",
  "Sao Paulo": "SP", "Santos": "SP", "Braganca Paulista": "SP", "Mirassol": "SP", "Ribeirao Preto": "SP", "Araraquara": "SP", "Campinas": "SP", "Limeira": "SP", "Itu": "SP", "Sao Bernardo do Campo": "SP", "Novo Horizonte": "SP", "Diadema": "SP", "Piracicaba": "SP", "Bauru": "SP",
  "Rio de Janeiro": "RJ", "Volta Redonda": "RJ", "Nova Iguacu": "RJ", "Marica": "RJ",
  "Porto Alegre": "RS", "Caxias do Sul": "RS", "Erechim": "RS", "Pelotas": "RS", "Bage": "RS", "Ijuí": "RS",
  "Curitiba": "PR", "Ponta Grossa": "PR", "Londrina": "PR", "Maringa": "PR", "Cianorte": "PR", "Cascavel": "PR",
  "Florianopolis": "SC", "Criciuma": "SC", "Chapeco": "SC", "Brusque": "SC", "Itajai": "SC", "Joinville": "SC", "Blumenau": "SC",
  "Salvador": "BA", "Feira de Santana": "BA", "Juazeiro": "BA",
  "Fortaleza": "CE", "Cuiaba": "MT", "Goiania": "GO", "Anapolis": "GO", "Aparecida de Goiania": "GO", "Catalao": "GO",
  "Recife": "PE", "Caruaru": "PE", "Natal": "RN", "Joao Pessoa": "PB", "Sao Luis": "MA", "Teresina": "PI", "Aracaju": "SE", "Maceio": "AL", "Arapiraca": "AL", "Palmeira dos Indios": "AL",
  "Manaus": "AM", "Belem": "PA", "Maraba": "PA", "Macapa": "AP", "Rio Branco": "AC", "Porto Acre": "AC", "Porto Velho": "RO", "Boa Vista": "RR", "Palmas": "TO", "Brasilia": "DF", "Ceilandia": "DF",
  "Vitoria": "ES", "Campo Grande": "MS"
};
const knockoutStageLabels = {
  "serie-d-r64": "2a fase",
  "serie-d-r32": "3a fase",
  "serie-d-r16": "Oitavas",
  "serie-d-qf": "Quartas",
  "serie-d-sf": "Semifinal",
  "serie-d-access-playoff": "Playoff de acesso",
  "serie-d-final": "Final",
  "serie-b-playoff": "Playoff de acesso",
  "serie-c-final": "Final",
  "copa-brasil-r1": "1a fase",
  "copa-brasil-r2": "2a fase",
  "copa-brasil-r3": "3a fase",
  "copa-brasil-r4": "4a fase",
  "copa-brasil-r5": "5a fase",
  "copa-brasil-r64": "1a fase",
  "copa-brasil-r32": "2a fase",
  "copa-brasil-r16": "Oitavas",
  "copa-brasil-qf": "Quartas",
  "copa-brasil-sf": "Semifinal",
  "copa-brasil-final": "Final",
  "copa-verde-group": "Grupos",
  "copa-verde-r16": "Oitavas",
  "copa-verde-qf": "Quartas",
  "copa-verde-sf": "Semifinal",
  "copa-verde-final": "Final",
  "copa-nordeste-group": "Grupos",
  "copa-nordeste-qf": "Quartas",
  "copa-nordeste-sf": "Semifinal",
  "copa-nordeste-final": "Final",
  "supercopa-brasil-final": "Final"
};

function inferTeamUf(team = {}) {
  if (team.uf) {
    return team.uf;
  }
  return cityUfMap[team.city] || "";
}

function competitionFamilySortValue(familyId = "") {
  return {
    brasileirao: 10,
    estaduais: 20,
    regionais: 30,
    "copa-brasil": 40,
    "supercopa-brasil": 50
  }[familyId] || 90;
}

function teamStrengthValue(team) {
  if (!team) {
    return 0;
  }
  return Number(configuredStrengthFromTeam(team) || team.strength || 0) * 4
    + Number(team.attack || 0)
    + Number(team.midfield || 0)
    + Number(team.defense || 0)
    + Number(team.morale || 0) * 0.2;
}
const firstNames = ["Lucas", "Gabriel", "Rafael", "Matheus", "Joao", "Pedro", "Bruno", "Felipe", "Diego", "Andre", "Caio", "Thiago", "Vitor", "Daniel", "Marcos", "Gustavo", "Leo", "Samuel", "Renan", "Igor", "Hugo", "Nathan", "Wesley", "Davi"];
const lastNames = ["Silva", "Santos", "Oliveira", "Souza", "Pereira", "Costa", "Rodrigues", "Almeida", "Barbosa", "Ribeiro", "Carvalho", "Moura", "Ferreira", "Lima", "Araujo", "Nunes", "Rocha", "Dias", "Cardoso", "Teixeira", "Gomes", "Martins", "Correia", "Cunha"];
const squadShape = [
  ["GOL", 1], ["GOL", 12],
  ["ZAG", 3], ["ZAG", 4], ["ZAG", 14],
  ["LD", 2], ["LE", 6],
  ["VOL", 5], ["VOL", 15],
  ["MC", 8], ["MC", 18], ["MEI", 10],
  ["PD", 7], ["PE", 11],
  ["ATA", 9], ["ATA", 19], ["MEI", 20], ["ATA", 21]
];

const baseTeams = [
  { id: "palmeiras", name: "Palmeiras", shortName: "Palmeiras", city: "Sao Paulo", stadium: "Allianz Parque", capacity: 43713, colors: ["#006437", "#ffffff"], attack: 84, midfield: 83, defense: 83, morale: 83, budget: 22.3 },
  { id: "flamengo", name: "Flamengo", shortName: "Flamengo", city: "Rio de Janeiro", stadium: "Maracana", capacity: 78838, colors: ["#c41230", "#111111"], attack: 84, midfield: 85, defense: 82, morale: 85, budget: 21.9 },
  { id: "cruzeiro", name: "Cruzeiro", shortName: "Cruzeiro", city: "Belo Horizonte", stadium: "Mineirao", capacity: 61846, colors: ["#003da5", "#ffffff"], attack: 77, midfield: 77, defense: 76, morale: 78, budget: 16.6 },
  { id: "corinthians", name: "Corinthians", shortName: "Corinthians", city: "Sao Paulo", stadium: "Neo Quimica Arena", capacity: 49205, colors: ["#111111", "#ffffff"], attack: 82, midfield: 81, defense: 80, morale: 80, budget: 15.4 },
  { id: "botafogo", name: "Botafogo", shortName: "Botafogo", city: "Rio de Janeiro", stadium: "Nilton Santos", capacity: 44661, colors: ["#111111", "#ffffff"], attack: 79, midfield: 79, defense: 77, morale: 77, budget: 11.5 },
  { id: "bahia", name: "Bahia", shortName: "Bahia", city: "Salvador", stadium: "Fonte Nova", capacity: 47907, colors: ["#005bac", "#e1251b"], attack: 78, midfield: 78, defense: 76, morale: 77, budget: 11.4 },
  { id: "fluminense", name: "Fluminense", shortName: "Fluminense", city: "Rio de Janeiro", stadium: "Maracana", capacity: 78838, colors: ["#7a1831", "#00613c"], attack: 80, midfield: 80, defense: 79, morale: 76, budget: 11.2 },
  { id: "gremio", name: "Gremio", shortName: "Gremio", city: "Porto Alegre", stadium: "Arena do Gremio", capacity: 55662, colors: ["#00a3e0", "#111111"], attack: 77, midfield: 76, defense: 75, morale: 75, budget: 10.4 },
  { id: "vasco", name: "Vasco da Gama", shortName: "Vasco", city: "Rio de Janeiro", stadium: "Sao Januario", capacity: 21880, colors: ["#111111", "#ffffff"], attack: 76, midfield: 76, defense: 75, morale: 75, budget: 10.1 },
  { id: "santos", name: "Santos", shortName: "Santos", city: "Santos", stadium: "Vila Belmiro", capacity: 16068, colors: ["#ffffff", "#111111"], attack: 76, midfield: 75, defense: 74, morale: 74, budget: 9.9 },
  { id: "bragantino", name: "Red Bull Bragantino", shortName: "RB Bragantino", city: "Braganca Paulista", stadium: "Nabizao", capacity: 17128, colors: ["#f2f2f2", "#d71920"], attack: 76, midfield: 75, defense: 75, morale: 74, budget: 8.9 },
  { id: "atletico-mg", name: "Atletico Mineiro", shortName: "Atletico-MG", city: "Belo Horizonte", stadium: "Arena MRV", capacity: 46000, colors: ["#111111", "#ffffff"], attack: 81, midfield: 80, defense: 80, morale: 76, budget: 8.8 },
  { id: "sao-paulo", name: "Sao Paulo", shortName: "Sao Paulo", city: "Sao Paulo", stadium: "Morumbis", capacity: 66795, colors: ["#ffffff", "#d71920"], attack: 80, midfield: 80, defense: 79, morale: 76, budget: 8.4 },
  { id: "internacional", name: "Internacional", shortName: "Internacional", city: "Porto Alegre", stadium: "Beira-Rio", capacity: 50128, colors: ["#c8102e", "#ffffff"], attack: 76, midfield: 76, defense: 75, morale: 75, budget: 7.2 },
  { id: "athletico-pr", name: "Athletico Paranaense", shortName: "Athletico-PR", city: "Curitiba", stadium: "Ligga Arena", capacity: 42372, colors: ["#ce1126", "#111111"], attack: 78, midfield: 78, defense: 77, morale: 73, budget: 4.7 },
  { id: "vitoria", name: "Vitoria", shortName: "Vitoria", city: "Salvador", stadium: "Barradao", capacity: 30000, colors: ["#d71920", "#111111"], attack: 70, midfield: 70, defense: 69, morale: 70, budget: 3.8 },
  { id: "coritiba", name: "Coritiba", shortName: "Coritiba", city: "Curitiba", stadium: "Couto Pereira", capacity: 40502, colors: ["#007a3d", "#ffffff"], attack: 69, midfield: 69, defense: 68, morale: 70, budget: 3.6 },
  { id: "mirassol", name: "Mirassol", shortName: "Mirassol", city: "Mirassol", stadium: "Maiao", capacity: 14534, colors: ["#f5c400", "#0b7a3b"], attack: 68, midfield: 68, defense: 67, morale: 69, budget: 3.0 },
  { id: "remo", name: "Remo", shortName: "Remo", city: "Belem", stadium: "Mangueirao", capacity: 45000, colors: ["#002f6c", "#ffffff"], attack: 65, midfield: 65, defense: 65, morale: 70, budget: 3.0 },
  { id: "chapecoense", name: "Chapecoense", shortName: "Chapecoense", city: "Chapeco", stadium: "Arena Conda", capacity: 20089, colors: ["#00843d", "#ffffff"], attack: 66, midfield: 66, defense: 66, morale: 68, budget: 1.8 }
];

const extraTeams = [
  { id: "america-mg", name: "America Mineiro", shortName: "America-MG", city: "Belo Horizonte", stadium: "Independencia", capacity: 23018, colors: ["#009639", "#ffffff"], attack: 66, midfield: 66, defense: 66, morale: 68, budget: 3.2, division: "B" },
  { id: "athletic", name: "Athletic Club", shortName: "Athletic", city: "Sao Joao del-Rei", stadium: "Joaquim Portugal", capacity: 6000, colors: ["#111111", "#ffffff"], attack: 63, midfield: 63, defense: 63, morale: 66, budget: 1.9, division: "B" },
  { id: "atletico-go", name: "Atletico Goianiense", shortName: "Atletico-GO", city: "Goiania", stadium: "Antonio Accioly", capacity: 12500, colors: ["#ff1e1e", "#111111"], attack: 66, midfield: 65, defense: 65, morale: 67, budget: 3.0, division: "B" },
  { id: "avai", name: "Avai", shortName: "Avai", city: "Florianopolis", stadium: "Ressacada", capacity: 17800, colors: ["#005eb8", "#ffffff"], attack: 64, midfield: 64, defense: 64, morale: 66, budget: 2.5, division: "B" },
  { id: "botafogo-sp", name: "Botafogo SP", shortName: "Botafogo-SP", city: "Ribeirao Preto", stadium: "Santa Cruz", capacity: 29292, colors: ["#e11d2e", "#ffffff"], attack: 62, midfield: 63, defense: 63, morale: 65, budget: 2.0, division: "B" },
  { id: "ceara", name: "Ceara", shortName: "Ceara", city: "Fortaleza", stadium: "Castelao", capacity: 63903, colors: ["#111111", "#ffffff"], attack: 67, midfield: 67, defense: 66, morale: 70, budget: 3.7, division: "B" },
  { id: "crb", name: "CRB", shortName: "CRB", city: "Maceio", stadium: "Rei Pele", capacity: 19000, colors: ["#d71920", "#ffffff"], attack: 64, midfield: 64, defense: 64, morale: 66, budget: 2.4, division: "B" },
  { id: "criciuma", name: "Criciuma", shortName: "Criciuma", city: "Criciuma", stadium: "Heriberto Hulse", capacity: 19300, colors: ["#f6c800", "#111111"], attack: 66, midfield: 65, defense: 65, morale: 68, budget: 3.0, division: "B" },
  { id: "cuiaba", name: "Cuiaba", shortName: "Cuiaba", city: "Cuiaba", stadium: "Arena Pantanal", capacity: 44003, colors: ["#f4c430", "#00843d"], attack: 65, midfield: 65, defense: 65, morale: 67, budget: 3.1, division: "B" },
  { id: "fortaleza", name: "Fortaleza", shortName: "Fortaleza", city: "Fortaleza", stadium: "Castelao", capacity: 63903, colors: ["#0055a4", "#d71920"], attack: 70, midfield: 70, defense: 69, morale: 72, budget: 5.2, division: "B" },
  { id: "goias", name: "Goias", shortName: "Goias", city: "Goiania", stadium: "Serrinha", capacity: 14525, colors: ["#00843d", "#ffffff"], attack: 65, midfield: 65, defense: 64, morale: 67, budget: 2.9, division: "B" },
  { id: "juventude", name: "Juventude", shortName: "Juventude", city: "Caxias do Sul", stadium: "Alfredo Jaconi", capacity: 19924, colors: ["#00843d", "#ffffff"], attack: 65, midfield: 64, defense: 64, morale: 66, budget: 2.8, division: "B" },
  { id: "londrina", name: "Londrina", shortName: "Londrina", city: "Londrina", stadium: "Cafe", capacity: 31019, colors: ["#005aa7", "#ffffff"], attack: 61, midfield: 61, defense: 62, morale: 64, budget: 1.7, division: "B" },
  { id: "nautico", name: "Nautico", shortName: "Nautico", city: "Recife", stadium: "Aflitos", capacity: 22000, colors: ["#d71920", "#ffffff"], attack: 62, midfield: 62, defense: 62, morale: 66, budget: 1.9, division: "B" },
  { id: "novorizontino", name: "Novorizontino", shortName: "Novorizontino", city: "Novo Horizonte", stadium: "Jorge Ismael", capacity: 16000, colors: ["#f6c800", "#111111"], attack: 66, midfield: 66, defense: 65, morale: 68, budget: 2.8, division: "B" },
  { id: "operario-pr", name: "Operario PR", shortName: "Operario-PR", city: "Ponta Grossa", stadium: "Germano Kruger", capacity: 10632, colors: ["#111111", "#ffffff"], attack: 63, midfield: 63, defense: 64, morale: 66, budget: 2.0, division: "B" },
  { id: "ponte-preta", name: "Ponte Preta", shortName: "Ponte Preta", city: "Campinas", stadium: "Moises Lucarelli", capacity: 19942, colors: ["#111111", "#ffffff"], attack: 63, midfield: 63, defense: 63, morale: 66, budget: 2.1, division: "B" },
  { id: "sao-bernardo", name: "Sao Bernardo", shortName: "Sao Bernardo", city: "Sao Bernardo do Campo", stadium: "1 de Maio", capacity: 12578, colors: ["#f6c800", "#111111"], attack: 63, midfield: 63, defense: 63, morale: 66, budget: 1.9, division: "B" },
  { id: "sport", name: "Sport", shortName: "Sport", city: "Recife", stadium: "Ilha do Retiro", capacity: 32983, colors: ["#d71920", "#111111"], attack: 67, midfield: 66, defense: 66, morale: 70, budget: 3.5, division: "B" },
  { id: "vila-nova", name: "Vila Nova", shortName: "Vila Nova", city: "Goiania", stadium: "Onesio Brasileiro Alvarenga", capacity: 11788, colors: ["#d71920", "#ffffff"], attack: 64, midfield: 64, defense: 64, morale: 67, budget: 2.4, division: "B" },

  { id: "amazonas", name: "Amazonas", shortName: "Amazonas", city: "Manaus", stadium: "Arena Amazonia", capacity: 44000, colors: ["#f6c800", "#111111"], attack: 61, midfield: 61, defense: 61, morale: 65, budget: 1.6, division: "C" },
  { id: "anapolis", name: "Anapolis", shortName: "Anapolis", city: "Anapolis", stadium: "Jonas Duarte", capacity: 17000, colors: ["#d71920", "#111111"], attack: 59, midfield: 60, defense: 60, morale: 64, budget: 1.2, division: "C" },
  { id: "barra", name: "Barra", shortName: "Barra", city: "Itajai", stadium: "Gigantao das Avenidas", capacity: 4000, colors: ["#005eb8", "#ffffff"], attack: 58, midfield: 59, defense: 59, morale: 63, budget: 1.0, division: "C" },
  { id: "botafogo-pb", name: "Botafogo PB", shortName: "Botafogo-PB", city: "Joao Pessoa", stadium: "Almeidao", capacity: 19000, colors: ["#111111", "#ffffff"], attack: 61, midfield: 61, defense: 61, morale: 66, budget: 1.5, division: "C" },
  { id: "brusque", name: "Brusque", shortName: "Brusque", city: "Brusque", stadium: "Augusto Bauer", capacity: 5000, colors: ["#f6c800", "#d71920"], attack: 62, midfield: 62, defense: 62, morale: 65, budget: 1.7, division: "C" },
  { id: "caxias", name: "Caxias", shortName: "Caxias", city: "Caxias do Sul", stadium: "Centenario", capacity: 18000, colors: ["#7a1831", "#ffffff"], attack: 60, midfield: 60, defense: 60, morale: 64, budget: 1.3, division: "C" },
  { id: "confianca", name: "Confianca", shortName: "Confianca", city: "Aracaju", stadium: "Batistao", capacity: 15575, colors: ["#005eb8", "#ffffff"], attack: 60, midfield: 60, defense: 60, morale: 65, budget: 1.3, division: "C" },
  { id: "ferroviaria", name: "Ferroviaria", shortName: "Ferroviaria", city: "Araraquara", stadium: "Fonte Luminosa", capacity: 25200, colors: ["#8b0000", "#ffffff"], attack: 61, midfield: 61, defense: 61, morale: 66, budget: 1.5, division: "C" },
  { id: "figueirense", name: "Figueirense", shortName: "Figueirense", city: "Florianopolis", stadium: "Orlando Scarpelli", capacity: 19908, colors: ["#111111", "#ffffff"], attack: 61, midfield: 61, defense: 61, morale: 66, budget: 1.6, division: "C" },
  { id: "floresta", name: "Floresta", shortName: "Floresta", city: "Fortaleza", stadium: "Presidente Vargas", capacity: 20000, colors: ["#00843d", "#ffffff"], attack: 58, midfield: 58, defense: 59, morale: 62, budget: 0.9, division: "C" },
  { id: "guarani", name: "Guarani", shortName: "Guarani", city: "Campinas", stadium: "Brinco de Ouro", capacity: 29130, colors: ["#00843d", "#ffffff"], attack: 63, midfield: 63, defense: 62, morale: 66, budget: 2.0, division: "C" },
  { id: "inter-limeira", name: "Inter de Limeira", shortName: "Inter de Limeira", city: "Limeira", stadium: "Limeirao", capacity: 18000, colors: ["#111111", "#ffffff"], attack: 59, midfield: 59, defense: 60, morale: 63, budget: 1.1, division: "C" },
  { id: "itabaiana", name: "Itabaiana", shortName: "Itabaiana", city: "Itabaiana", stadium: "Etelvino Mendonca", capacity: 12000, colors: ["#d71920", "#ffffff"], attack: 58, midfield: 59, defense: 59, morale: 64, budget: 1.0, division: "C" },
  { id: "ituano", name: "Ituano", shortName: "Ituano", city: "Itu", stadium: "Novelli Junior", capacity: 18560, colors: ["#d71920", "#111111"], attack: 62, midfield: 62, defense: 61, morale: 65, budget: 1.8, division: "C" },
  { id: "maranhao", name: "Maranhao", shortName: "Maranhao", city: "Sao Luis", stadium: "Castelao MA", capacity: 40000, colors: ["#005eb8", "#d71920"], attack: 59, midfield: 59, defense: 59, morale: 64, budget: 1.1, division: "C" },
  { id: "maringa", name: "Maringa", shortName: "Maringa", city: "Maringa", stadium: "Willie Davids", capacity: 21600, colors: ["#111111", "#ffffff"], attack: 60, midfield: 60, defense: 60, morale: 65, budget: 1.4, division: "C" },
  { id: "paysandu", name: "Paysandu", shortName: "Paysandu", city: "Belem", stadium: "Curuzu", capacity: 16200, colors: ["#005eb8", "#ffffff"], attack: 64, midfield: 63, defense: 63, morale: 71, budget: 2.2, division: "C" },
  { id: "santa-cruz", name: "Santa Cruz", shortName: "Santa Cruz", city: "Recife", stadium: "Arruda", capacity: 60044, colors: ["#d71920", "#111111"], attack: 63, midfield: 63, defense: 62, morale: 72, budget: 2.1, division: "C" },
  { id: "volta-redonda", name: "Volta Redonda", shortName: "Volta Redonda", city: "Volta Redonda", stadium: "Raulino de Oliveira", capacity: 18230, colors: ["#f6c800", "#111111"], attack: 61, midfield: 61, defense: 61, morale: 66, budget: 1.5, division: "C" },
  { id: "ypiranga", name: "Ypiranga", shortName: "Ypiranga", city: "Erechim", stadium: "Colosso da Lagoa", capacity: 30000, colors: ["#f6c800", "#00843d"], attack: 61, midfield: 61, defense: 61, morale: 66, budget: 1.5, division: "C" },

  { id: "abc", name: "ABC", shortName: "ABC", city: "Natal", stadium: "Frasqueirao", capacity: 18000, colors: ["#111111", "#ffffff"], attack: 58, midfield: 58, defense: 59, morale: 66, budget: 1.1, division: "D" },
  { id: "agua-santa", name: "Agua Santa", shortName: "Agua Santa", city: "Diadema", stadium: "Distrital do Inamar", capacity: 10000, colors: ["#005eb8", "#ffffff"], attack: 58, midfield: 58, defense: 58, morale: 63, budget: 0.9, division: "D" },
  { id: "aguia-maraba", name: "Aguia de Maraba", shortName: "Aguia", city: "Maraba", stadium: "Zinho Oliveira", capacity: 5000, colors: ["#005eb8", "#d71920"], attack: 56, midfield: 57, defense: 57, morale: 62, budget: 0.7, division: "D" },
  { id: "altos", name: "Altos", shortName: "Altos", city: "Altos", stadium: "Felipao", capacity: 4000, colors: ["#00843d", "#ffffff"], attack: 57, midfield: 57, defense: 57, morale: 63, budget: 0.8, division: "D" },
  { id: "america-rn", name: "America RN", shortName: "America-RN", city: "Natal", stadium: "Arena das Dunas", capacity: 31000, colors: ["#d71920", "#ffffff"], attack: 59, midfield: 59, defense: 58, morale: 67, budget: 1.2, division: "D" },
  { id: "america-rj", name: "America RJ", shortName: "America-RJ", city: "Rio de Janeiro", stadium: "Giulite Coutinho", capacity: 13544, colors: ["#d71920", "#ffffff"], attack: 55, midfield: 56, defense: 56, morale: 61, budget: 0.6, division: "D" },
  { id: "aparecidense", name: "Aparecidense", shortName: "Aparecidense", city: "Aparecida de Goiania", stadium: "Annibal Batista", capacity: 8000, colors: ["#003da5", "#f97316"], attack: 58, midfield: 58, defense: 58, morale: 64, budget: 0.9, division: "D" },
  { id: "asa", name: "ASA", shortName: "ASA", city: "Arapiraca", stadium: "Coaracy da Mata", capacity: 10000, colors: ["#111111", "#ffffff"], attack: 58, midfield: 58, defense: 58, morale: 66, budget: 1.0, division: "D" },
  { id: "atletico-ce", name: "Atletico Cearense", shortName: "Atletico-CE", city: "Fortaleza", stadium: "Domingao", capacity: 10000, colors: ["#ff7a00", "#111111"], attack: 56, midfield: 56, defense: 57, morale: 61, budget: 0.7, division: "D" },
  { id: "brasil-pelotas", name: "Brasil de Pelotas", shortName: "Brasil de Pelotas", city: "Pelotas", stadium: "Bento Freitas", capacity: 18000, colors: ["#d71920", "#111111"], attack: 58, midfield: 58, defense: 58, morale: 66, budget: 1.0, division: "D" },
  { id: "capital", name: "Capital", shortName: "Capital", city: "Brasilia", stadium: "JK", capacity: 2500, colors: ["#60a5fa", "#ffffff"], attack: 55, midfield: 55, defense: 55, morale: 60, budget: 0.5, division: "D" },
  { id: "ceilandia", name: "Ceilandia", shortName: "Ceilandia", city: "Ceilandia", stadium: "Abadiao", capacity: 4000, colors: ["#111111", "#ffffff"], attack: 56, midfield: 56, defense: 56, morale: 61, budget: 0.6, division: "D" },
  { id: "central", name: "Central", shortName: "Central", city: "Caruaru", stadium: "Lacerdao", capacity: 20000, colors: ["#111111", "#ffffff"], attack: 56, midfield: 56, defense: 56, morale: 62, budget: 0.7, division: "D" },
  { id: "cianorte", name: "Cianorte", shortName: "Cianorte", city: "Cianorte", stadium: "Albino Turbay", capacity: 5000, colors: ["#005eb8", "#ffffff"], attack: 57, midfield: 57, defense: 57, morale: 62, budget: 0.8, division: "D" },
  { id: "crac", name: "CRAC", shortName: "CRAC", city: "Catalao", stadium: "Genervino Fonseca", capacity: 12000, colors: ["#005eb8", "#ffffff"], attack: 56, midfield: 56, defense: 56, morale: 62, budget: 0.7, division: "D" },
  { id: "csa", name: "CSA", shortName: "CSA", city: "Maceio", stadium: "Rei Pele", capacity: 19000, colors: ["#005eb8", "#ffffff"], attack: 59, midfield: 59, defense: 58, morale: 68, budget: 1.3, division: "D" },
  { id: "cse", name: "CSE", shortName: "CSE", city: "Palmeira dos Indios", stadium: "Juca Sampaio", capacity: 7000, colors: ["#f6c800", "#00843d"], attack: 55, midfield: 56, defense: 56, morale: 61, budget: 0.6, division: "D" },
  { id: "humaita", name: "Humaita", shortName: "Humaita", city: "Porto Acre", stadium: "Florestao", capacity: 12000, colors: ["#00843d", "#ffffff"], attack: 54, midfield: 55, defense: 55, morale: 60, budget: 0.5, division: "D" },
  { id: "marcilio-dias", name: "Marcilio Dias", shortName: "Marcilio Dias", city: "Itajai", stadium: "Hercilio Luz", capacity: 6000, colors: ["#d71920", "#003da5"], attack: 57, midfield: 57, defense: 57, morale: 63, budget: 0.8, division: "D" },
  { id: "moto-club", name: "Moto Club", shortName: "Moto Club", city: "Sao Luis", stadium: "Castelao MA", capacity: 40000, colors: ["#d71920", "#111111"], attack: 58, midfield: 58, defense: 57, morale: 67, budget: 1.0, division: "D" },
  { id: "nova-mutum", name: "Nova Mutum", shortName: "Nova Mutum", city: "Nova Mutum", stadium: "Valdir Wons", capacity: 3000, colors: ["#f6c800", "#00843d"], attack: 55, midfield: 55, defense: 56, morale: 61, budget: 0.5, division: "D" },
  { id: "portuguesa-rj", name: "Portuguesa RJ", shortName: "Portuguesa-RJ", city: "Rio de Janeiro", stadium: "Luso Brasileiro", capacity: 17000, colors: ["#00843d", "#d71920"], attack: 57, midfield: 57, defense: 57, morale: 63, budget: 0.8, division: "D" },
  { id: "retro", name: "Retro", shortName: "Retro", city: "Camaragibe", stadium: "Arena Pernambuco", capacity: 44248, colors: ["#f6c800", "#003da5"], attack: 59, midfield: 59, defense: 58, morale: 66, budget: 1.2, division: "D" },
  { id: "sergipe", name: "Sergipe", shortName: "Sergipe", city: "Aracaju", stadium: "Batistao", capacity: 15575, colors: ["#d71920", "#ffffff"], attack: 57, midfield: 57, defense: 57, morale: 64, budget: 0.8, division: "D" }
];

const realNamePool = [
  "Weverton", "Agustin Rossi", "Cassio", "Everson", "Joao Ricardo", "Santos", "Lucas Perri", "Bento",
  "Gustavo Gomez", "Murilo", "Leo Ortiz", "Leo Pereira", "Fagner", "Marcos Rocha", "Alex Sandro", "Guilherme Arana",
  "Rodrigo Caio", "Pedro Henrique", "Jemerson", "Kannemann", "Luan Peres", "Nino", "Thiago Silva", "Fabricio Bruno",
  "Erick Pulgar", "Allan", "Anibal Moreno", "Andre", "Gerson", "Maycon", "Matheus Pereira", "Alan Patrick",
  "Raphael Veiga", "Arrascaeta", "Philippe Coutinho", "Lucas Moura", "Oscar", "Hulk", "Dudu", "Bruno Henrique",
  "Pedro", "Gabigol", "Luciano", "Calleri", "Yuri Alberto", "Rony", "Flaco Lopez", "Paulinho"
];

const realNamesByTeam = {
  palmeiras: ["Weverton", "Marcos Rocha", "Gustavo Gomez", "Murilo", "Piquerez", "Anibal Moreno", "Ze Rafael", "Raphael Veiga", "Felipe Anderson", "Dudu", "Flaco Lopez", "Rony", "Mayke", "Richard Rios", "Vanderlan", "Bruno Rodrigues", "Lazaro", "Fabinho"],
  flamengo: ["Agustin Rossi", "Varela", "Leo Ortiz", "Leo Pereira", "Alex Sandro", "Erick Pulgar", "Allan", "Gerson", "Arrascaeta", "Pedro", "Bruno Henrique", "Everton Cebolinha", "Luiz Araujo", "De la Cruz", "Ayrton Lucas", "Evertton Araujo", "Matheus Cunha", "Michael"],
  cruzeiro: ["Cassio", "William", "Joao Marcelo", "Villalba", "Marlon", "Lucas Romero", "Matheus Henrique", "Matheus Pereira", "Kaio Jorge", "Gabriel Veron", "Dudu", "Lautaro Diaz", "Rafa Silva", "Walace", "Ramiro", "Fagner", "Anderson", "Japa"],
  corinthians: ["Hugo Souza", "Fagner", "Felix Torres", "Caca", "Matheuzinho", "Raniele", "Maycon", "Rodrigo Garro", "Memphis Depay", "Yuri Alberto", "Angel Romero", "Talles Magno", "Igor Coronado", "Breno Bidon", "Charles", "Matheus Bidu", "Caca", "Gustavo Henrique"],
  botafogo: ["John", "Vitinho", "Bastos", "Alexander Barboza", "Alex Telles", "Marlon Freitas", "Gregore", "Jeffinho", "Savarino", "Igor Jesus", "Tiquinho Soares", "Danilo Barbosa", "Cuiabano", "Junior Santos", "Allan", "Matheus Martins", "Oscar Romero", "Raul"],
  bahia: ["Marcos Felipe", "Gilberto", "Kanu", "Victor Cuesta", "Luciano Juba", "Caio Alexandre", "Jean Lucas", "Everton Ribeiro", "Cauly", "Thaciano", "Everaldo", "Biel", "Ademir", "Santiago Arias", "Rezende", "Acevedo", "Rafael Ratao", "David Duarte"],
  fluminense: ["Fabio", "Samuel Xavier", "Thiago Silva", "Manoel", "Marcelo", "Andre", "Martinelli", "Ganso", "Jhon Arias", "German Cano", "Keno", "Lima", "John Kennedy", "Felipe Melo", "Diogo Barbosa", "Nonato", "Serna", "Isaac"],
  gremio: ["Marchesin", "Joao Pedro", "Kannemann", "Rodrigo Ely", "Reinaldo", "Villasanti", "Pepe", "Cristaldo", "Soteldo", "Diego Costa", "Braithwaite", "Edenilson", "Pavon", "Nathan Fernandes", "Dodi", "Gustavo Martins", "Mayk", "Caique"],
  vasco: ["Leo Jardim", "Paulo Henrique", "Maicon", "Leo", "Lucas Piton", "Hugo Moura", "Mateus Carvalho", "Philippe Coutinho", "Payet", "Vegetti", "Adson", "David", "Rayan", "Praxedes", "Joao Victor", "Jair", "Rossi", "Keiller"],
  santos: ["Gabriel Brazao", "JP Chermont", "Gil", "Joaquim", "Escobar", "Joao Schmidt", "Diego Pituca", "Giuliano", "Otero", "Guilherme", "Willian Bigode", "Pedrinho", "Tiquinho Soares", "Serginho", "Sandry", "Hayner", "Souza", "Wendel Silva"]
};

const realPositionsByTeam = {
  palmeiras: ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA", "ATA", "LD", "MC", "LE", "PE", "PE", "VOL"],
  flamengo: ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "VOL", "MC", "MEI", "ATA", "PE", "PE", "PD", "MC", "LE", "VOL", "GOL", "PE"],
  cruzeiro: ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "ATA", "PD", "PE", "ATA", "ATA", "VOL", "MC", "LD", "GOL", "MC"],
  corinthians: ["GOL", "LD", "ZAG", "ZAG", "LD", "VOL", "MC", "MEI", "ATA", "ATA", "PD", "PE", "MEI", "MC", "VOL", "LE", "ZAG", "ZAG"],
  botafogo: ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "VOL", "PE", "PD", "ATA", "ATA", "MC", "LE", "PD", "VOL", "PE", "MEI", "GOL"],
  bahia: ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "MEI", "ATA", "ATA", "PE", "PD", "LD", "VOL", "VOL", "PE", "ZAG"],
  fluminense: ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "PD", "ATA", "PE", "MC", "ATA", "ZAG", "LE", "MC", "PE", "ATA"],
  gremio: ["GOL", "LD", "ZAG", "ZAG", "LE", "MC", "VOL", "MEI", "PE", "ATA", "ATA", "MC", "PD", "PE", "VOL", "ZAG", "LE", "GOL"],
  vasco: ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "MEI", "ATA", "PD", "PE", "ATA", "MC", "ZAG", "VOL", "PD", "GOL"],
  santos: ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA", "PE", "ATA", "ATA", "VOL", "LD", "LE", "ATA"]
};

const referenceSquads = {
  palmeiras: [
    { number: 1, name: "Carlos Miguel", position: "GOL", age: 27, quality: 78 },
    { number: 14, name: "Marcelo Lomba", position: "GOL", age: 39, quality: 62 },
    { number: 24, name: "Aranha", position: "GOL", age: 21, quality: 58 },
    { number: 3, name: "Bruno Fuchs", position: "ZAG", age: 27, quality: 78 },
    { number: 26, name: "Murilo", position: "ZAG", age: 29, quality: 79 },
    { number: 15, name: "Gustavo Gomez", position: "ZAG", age: 33, quality: 80 },
    { number: 43, name: "Luis Benedetti", position: "ZAG", age: 19, quality: 74 },
    { number: 22, name: "Joaquin Piquerez", position: "LE", age: 27, quality: 82 },
    { number: 6, name: "Jefte", position: "LE", age: 22, quality: 78 },
    { number: 56, name: "Arthur Gabriel", position: "LE", age: 20, quality: 58 },
    { number: 4, name: "Agustin Giay", position: "LD", age: 22, quality: 81 },
    { number: 12, name: "Khellven", position: "LD", age: 25, quality: 79 },
    { number: 32, name: "Emiliano Martinez", position: "VOL", age: 26, quality: 80 },
    { number: 17, name: "Marlon Freitas", position: "VOL", age: 31, quality: 78 },
    { number: 50, name: "Luis Pacheco", position: "VOL", age: 18, quality: 64 },
    { number: 8, name: "Andreas Pereira", position: "MC", age: 30, quality: 84 },
    { number: 30, name: "Lucas Evangelista", position: "MC", age: 31, quality: 77 },
    { number: 48, name: "Larson", position: "MC", age: 20, quality: 63 },
    { number: 38, name: "Figueiredo", position: "MC", age: 20, quality: 58 },
    { number: 18, name: "Mauricio", position: "MEI", age: 24, quality: 83 },
    { number: 33, name: "Erick Bele", position: "MEI", age: 19, quality: 68 },
    { number: 7, name: "Felipe Anderson", position: "PE", age: 33, quality: 76 },
    { number: 37, name: "Riquelme Fillipi", position: "PE", age: 19, quality: 68 },
    { number: 11, name: "Jhon Arias", position: "PD", age: 28, quality: 84 },
    { number: 40, name: "Allan", position: "PD", age: 22, quality: 84 },
    { number: 10, name: "Paulinho", position: "ATA", age: 25, quality: 82 },
    { number: 19, name: "Ramon Sosa", position: "ATA", age: 26, quality: 81 },
    { number: 9, name: "Vitor Roque", position: "ATA", age: 21, quality: 86 },
    { number: 42, name: "Jose Manuel Lopez", position: "ATA", age: 25, quality: 84 },
    { number: 31, name: "Luighi", position: "ATA", age: 20, quality: 75 }
  ],
  flamengo: [
    { number: 1, name: "Agustin Rossi", position: "GOL", age: 30, quality: 81 },
    { number: 42, name: "Andrew", position: "GOL", age: 24, quality: 79 },
    { number: 49, name: "Dyogo Alves", position: "GOL", age: 22, quality: 62 },
    { number: 3, name: "Leo Ortiz", position: "ZAG", age: 30, quality: 83 },
    { number: 44, name: "Vitao", position: "ZAG", age: 26, quality: 82 },
    { number: 4, name: "Leo Pereira", position: "ZAG", age: 30, quality: 81 },
    { number: 13, name: "Danilo", position: "ZAG", age: 34, quality: 75 },
    { number: 61, name: "Joao Souza", position: "ZAG", age: 19, quality: 66 },
    { number: 6, name: "Ayrton Lucas", position: "LE", age: 28, quality: 78 },
    { number: 26, name: "Alex Sandro", position: "LE", age: 35, quality: 73 },
    { number: 22, name: "Emerson Royal", position: "LD", age: 27, quality: 80 },
    { number: 2, name: "Guillermo Varela", position: "LD", age: 33, quality: 72 },
    { number: 5, name: "Erick Pulgar", position: "VOL", age: 32, quality: 78 },
    { number: 21, name: "Jorginho", position: "VOL", age: 34, quality: 78 },
    { number: 52, name: "Evertton Araujo", position: "VOL", age: 23, quality: 78 },
    { number: 18, name: "Nicolas de la Cruz", position: "MC", age: 28, quality: 82 },
    { number: 8, name: "Saul Niguez", position: "MC", age: 31, quality: 74 },
    { number: 20, name: "Lucas Paqueta", position: "MEI", age: 28, quality: 85 },
    { number: 10, name: "Giorgian de Arrascaeta", position: "MEI", age: 31, quality: 84 },
    { number: 15, name: "Jorge Carrascal", position: "MEI", age: 27, quality: 82 },
    { number: 16, name: "Samuel Lino", position: "PE", age: 26, quality: 84 },
    { number: 11, name: "Everton", position: "PE", age: 30, quality: 80 },
    { number: 19, name: "Gonzalo Plata", position: "PD", age: 25, quality: 80 },
    { number: 7, name: "Luiz Araujo", position: "PD", age: 29, quality: 79 },
    { number: 9, name: "Pedro", position: "ATA", age: 28, quality: 84 },
    { number: 64, name: "Wallace Yan", position: "ATA", age: 21, quality: 79 },
    { number: 27, name: "Bruno Henrique", position: "ATA", age: 35, quality: 70 }
  ]
};

const generatedSerieAReferenceSquads = {
  "cruzeiro": [
    {
      "number": 31,
      "name": "Matheus Cunha",
      "position": "GOL",
      "age": 24,
      "quality": 76
    },
    {
      "number": 81,
      "name": "Otavio Costa",
      "position": "GOL",
      "age": 20,
      "quality": 81
    },
    {
      "number": 1,
      "name": "Cassio",
      "position": "GOL",
      "age": 38,
      "quality": 79
    },
    {
      "number": 15,
      "name": "Fabricio Bruno",
      "position": "ZAG",
      "age": 30,
      "quality": 79
    },
    {
      "number": 43,
      "name": "Joao Marcelo",
      "position": "ZAG",
      "age": 25,
      "quality": 76
    },
    {
      "number": 34,
      "name": "Jonathan Jesus",
      "position": "ZAG",
      "age": 21,
      "quality": 75
    },
    {
      "number": 25,
      "name": "Lucas Villalba",
      "position": "ZAG",
      "age": 31,
      "quality": 74
    },
    {
      "number": 44,
      "name": "Bruno Alves",
      "position": "ZAG",
      "age": 20,
      "quality": 81
    },
    {
      "number": 33,
      "name": "Janderson",
      "position": "ZAG",
      "age": 20,
      "quality": 73
    },
    {
      "number": 6,
      "name": "Kaiki",
      "position": "LE",
      "age": 23,
      "quality": 79
    },
    {
      "number": 36,
      "name": "Kaua Prates",
      "position": "LE",
      "age": 17,
      "quality": 78
    },
    {
      "number": 12,
      "name": "William",
      "position": "LD",
      "age": 31,
      "quality": 75
    },
    {
      "number": 2,
      "name": "Kaua Moraes",
      "position": "LD",
      "age": 19,
      "quality": 81
    },
    {
      "number": 23,
      "name": "Fagner",
      "position": "LD",
      "age": 36,
      "quality": 79
    },
    {
      "number": 5,
      "name": "Walace",
      "position": "VOL",
      "age": 31,
      "quality": 75
    },
    {
      "number": 29,
      "name": "Lucas Romero",
      "position": "VOL",
      "age": 32,
      "quality": 75
    },
    {
      "number": 16,
      "name": "Lucas Silva",
      "position": "VOL",
      "age": 33,
      "quality": 80
    },
    {
      "number": 35,
      "name": "Murilo Rhikman",
      "position": "VOL",
      "age": 20,
      "quality": 81
    },
    {
      "number": 11,
      "name": "Gerson",
      "position": "MC",
      "age": 28,
      "quality": 80
    },
    {
      "number": 88,
      "name": "Christian",
      "position": "MC",
      "age": 25,
      "quality": 78
    },
    {
      "number": 8,
      "name": "Matheus Henrique",
      "position": "MC",
      "age": 28,
      "quality": 77
    },
    {
      "number": 77,
      "name": "Japa",
      "position": "MC",
      "age": 22,
      "quality": 80
    },
    {
      "number": 10,
      "name": "Matheus Pereira",
      "position": "MEI",
      "age": 30,
      "quality": 79
    },
    {
      "number": 17,
      "name": "Luis Sinisterra",
      "position": "PE",
      "age": 26,
      "quality": 78
    },
    {
      "number": 94,
      "name": "Wanderson",
      "position": "PE",
      "age": 31,
      "quality": 75
    },
    {
      "number": 70,
      "name": "Kaique Kenji",
      "position": "PE",
      "age": 20,
      "quality": 76
    },
    {
      "number": 9,
      "name": "Bruno Rodrigues",
      "position": "PE",
      "age": 29,
      "quality": 75
    },
    {
      "number": 99,
      "name": "Keny Arroyo",
      "position": "PD",
      "age": 20,
      "quality": 78
    },
    {
      "number": 7,
      "name": "Marquinhos",
      "position": "PD",
      "age": 23,
      "quality": 76
    },
    {
      "number": 19,
      "name": "Kaio Jorge",
      "position": "ATA",
      "age": 24,
      "quality": 80
    },
    {
      "number": 22,
      "name": "Neiser Villarreal",
      "position": "ATA",
      "age": 21,
      "quality": 75
    },
    {
      "number": 91,
      "name": "Chico da Costa",
      "position": "ATA",
      "age": 31,
      "quality": 74
    }
  ],
  "corinthians": [
    {
      "number": 1,
      "name": "Hugo Souza",
      "position": "GOL",
      "age": 27,
      "quality": 83
    },
    {
      "number": 32,
      "name": "Matheus Donelli",
      "position": "GOL",
      "age": 23,
      "quality": 79
    },
    {
      "number": 40,
      "name": "Felipe Longo",
      "position": "GOL",
      "age": 21,
      "quality": 85
    },
    {
      "number": 51,
      "name": "Kaue",
      "position": "GOL",
      "age": 22,
      "quality": 77
    },
    {
      "number": 4,
      "name": "Tchoca",
      "position": "ZAG",
      "age": 22,
      "quality": 79
    },
    {
      "number": 5,
      "name": "Andre Ramalho",
      "position": "ZAG",
      "age": 34,
      "quality": 76
    },
    {
      "number": 13,
      "name": "Gustavo Henrique",
      "position": "ZAG",
      "age": 33,
      "quality": 84
    },
    {
      "number": 3,
      "name": "Gabriel Paulista",
      "position": "ZAG",
      "age": 35,
      "quality": 83
    },
    {
      "number": 98,
      "name": "Renato Santos",
      "position": "ZAG",
      "age": 21,
      "quality": 76
    },
    {
      "number": 21,
      "name": "Matheus Bidu",
      "position": "LE",
      "age": 27,
      "quality": 81
    },
    {
      "number": 46,
      "name": "Hugo",
      "position": "LE",
      "age": 28,
      "quality": 79
    },
    {
      "number": 26,
      "name": "Fabrizio Angileri",
      "position": "LE",
      "age": 32,
      "quality": 84
    },
    {
      "number": 2,
      "name": "Matheuzinho",
      "position": "LD",
      "age": 25,
      "quality": 82
    },
    {
      "number": 20,
      "name": "Pedro Milans",
      "position": "LD",
      "age": 24,
      "quality": 79
    },
    {
      "number": 14,
      "name": "Raniele",
      "position": "VOL",
      "age": 29,
      "quality": 80
    },
    {
      "number": 29,
      "name": "Allan",
      "position": "VOL",
      "age": 29,
      "quality": 80
    },
    {
      "number": 35,
      "name": "Charles",
      "position": "VOL",
      "age": 29,
      "quality": 79
    },
    {
      "number": 7,
      "name": "Breno Bidon",
      "position": "MC",
      "age": 21,
      "quality": 83
    },
    {
      "number": 49,
      "name": "Andre",
      "position": "MC",
      "age": 19,
      "quality": 83
    },
    {
      "number": 23,
      "name": "Matheus Pereira",
      "position": "MC",
      "age": 28,
      "quality": 79
    },
    {
      "number": 80,
      "name": "Alex Santana",
      "position": "MC",
      "age": 30,
      "quality": 79
    },
    {
      "number": 19,
      "name": "Andre Carrillo",
      "position": "MC",
      "age": 34,
      "quality": 83
    },
    {
      "number": 54,
      "name": "Bahia",
      "position": "MC",
      "age": 20,
      "quality": 77
    },
    {
      "number": 8,
      "name": "Rodrigo Garro",
      "position": "MEI",
      "age": 28,
      "quality": 82
    },
    {
      "number": 77,
      "name": "Jesse Lingard",
      "position": "MEI",
      "age": 33,
      "quality": 79
    },
    {
      "number": 52,
      "name": "Zakaria Labyad",
      "position": "MEI",
      "age": 33,
      "quality": 84
    },
    {
      "number": 31,
      "name": "Kayke",
      "position": "PE",
      "age": 22,
      "quality": 78
    },
    {
      "number": 11,
      "name": "Vitinho",
      "position": "PE",
      "age": 32,
      "quality": 78
    },
    {
      "number": 37,
      "name": "Kaio Cesar",
      "position": "PD",
      "age": 22,
      "quality": 80
    },
    {
      "number": 61,
      "name": "Dieguinho",
      "position": "PD",
      "age": 18,
      "quality": 80
    },
    {
      "number": 10,
      "name": "Memphis Depay",
      "position": "ATA",
      "age": 32,
      "quality": 81
    },
    {
      "number": 9,
      "name": "Yuri Alberto",
      "position": "ATA",
      "age": 25,
      "quality": 84
    },
    {
      "number": 56,
      "name": "Gui Negao",
      "position": "ATA",
      "age": 19,
      "quality": 81
    },
    {
      "number": 18,
      "name": "Pedro Raul",
      "position": "ATA",
      "age": 29,
      "quality": 80
    }
  ],
  "botafogo": [
    {
      "number": 24,
      "name": "Leo Linck",
      "position": "GOL",
      "age": 25,
      "quality": 78
    },
    {
      "number": 22,
      "name": "Neto",
      "position": "GOL",
      "age": 36,
      "quality": 74
    },
    {
      "number": 1,
      "name": "Raul",
      "position": "GOL",
      "age": 28,
      "quality": 83
    },
    {
      "number": 40,
      "name": "Cristhian Loor",
      "position": "GOL",
      "age": 20,
      "quality": 82
    },
    {
      "number": 20,
      "name": "Alexander Barboza",
      "position": "ZAG",
      "age": 31,
      "quality": 77
    },
    {
      "number": 5,
      "name": "Nahuel Ferraresi",
      "position": "ZAG",
      "age": 27,
      "quality": 78
    },
    {
      "number": 31,
      "name": "Kaio",
      "position": "ZAG",
      "age": 30,
      "quality": 76
    },
    {
      "number": 15,
      "name": "Bastos",
      "position": "ZAG",
      "age": 35,
      "quality": 80
    },
    {
      "number": 98,
      "name": "Anthony",
      "position": "ZAG",
      "age": 20,
      "quality": 82
    },
    {
      "number": 3,
      "name": "Ythallo",
      "position": "ZAG",
      "age": 21,
      "quality": 81
    },
    {
      "number": 13,
      "name": "Alex Telles",
      "position": "LE",
      "age": 33,
      "quality": 76
    },
    {
      "number": 21,
      "name": "Marcal",
      "position": "LE",
      "age": 37,
      "quality": 80
    },
    {
      "number": 67,
      "name": "Jhoan Hernandez",
      "position": "LE",
      "age": 20,
      "quality": 82
    },
    {
      "number": 27,
      "name": "Caio Roque",
      "position": "LE",
      "age": 24,
      "quality": 74
    },
    {
      "number": 2,
      "name": "Vitinho",
      "position": "LD",
      "age": 26,
      "quality": 79
    },
    {
      "number": 4,
      "name": "Mateo Ponte",
      "position": "LD",
      "age": 22,
      "quality": 75
    },
    {
      "number": 28,
      "name": "Newton",
      "position": "VOL",
      "age": 26,
      "quality": 77
    },
    {
      "number": 25,
      "name": "Allan",
      "position": "VOL",
      "age": 35,
      "quality": 73
    },
    {
      "number": 55,
      "name": "Wallace Davi",
      "position": "VOL",
      "age": 19,
      "quality": 75
    },
    {
      "number": 8,
      "name": "Danilo",
      "position": "MC",
      "age": 25,
      "quality": 81
    },
    {
      "number": 6,
      "name": "Cristian Medina",
      "position": "MC",
      "age": 23,
      "quality": 79
    },
    {
      "number": 88,
      "name": "Edenilson",
      "position": "MC",
      "age": 36,
      "quality": 80
    },
    {
      "number": 23,
      "name": "Santiago Rodriguez",
      "position": "MEI",
      "age": 26,
      "quality": 78
    },
    {
      "number": 14,
      "name": "Jordan Barrera",
      "position": "MEI",
      "age": 20,
      "quality": 76
    },
    {
      "number": 10,
      "name": "Alvaro Montoro",
      "position": "PE",
      "age": 19,
      "quality": 79
    },
    {
      "number": 11,
      "name": "Matheus Martins",
      "position": "PE",
      "age": 22,
      "quality": 77
    },
    {
      "number": 16,
      "name": "Nathan Fernandes",
      "position": "PD",
      "age": 21,
      "quality": 76
    },
    {
      "number": 17,
      "name": "Junior Santos",
      "position": "PD",
      "age": 31,
      "quality": 76
    },
    {
      "number": 77,
      "name": "Lucas Villalba",
      "position": "PD",
      "age": 24,
      "quality": 76
    },
    {
      "number": 30,
      "name": "Joaquin Correa",
      "position": "ATA",
      "age": 31,
      "quality": 75
    },
    {
      "number": 19,
      "name": "Arthur Cabral",
      "position": "ATA",
      "age": 28,
      "quality": 79
    },
    {
      "number": 9,
      "name": "Chris Ramos",
      "position": "ATA",
      "age": 29,
      "quality": 77
    },
    {
      "number": 37,
      "name": "Kadir Barria",
      "position": "ATA",
      "age": 18,
      "quality": 75
    }
  ],
  "bahia": [
    {
      "number": 1,
      "name": "Ronaldo",
      "position": "GOL",
      "age": 29,
      "quality": 77
    },
    {
      "number": 34,
      "name": "Joao Paulo",
      "position": "GOL",
      "age": 30,
      "quality": 77
    },
    {
      "number": 22,
      "name": "Leo Vieira",
      "position": "GOL",
      "age": 35,
      "quality": 80
    },
    {
      "number": 93,
      "name": "Victor",
      "position": "GOL",
      "age": 20,
      "quality": 74
    },
    {
      "number": 21,
      "name": "Santiago Ramos Mingo",
      "position": "ZAG",
      "age": 24,
      "quality": 80
    },
    {
      "number": 3,
      "name": "Gabriel Xavier",
      "position": "ZAG",
      "age": 25,
      "quality": 77
    },
    {
      "number": 4,
      "name": "Kanu",
      "position": "ZAG",
      "age": 29,
      "quality": 77
    },
    {
      "number": 33,
      "name": "David Duarte",
      "position": "ZAG",
      "age": 31,
      "quality": 75
    },
    {
      "number": 43,
      "name": "Luiz Gustavo",
      "position": "ZAG",
      "age": 20,
      "quality": 82
    },
    {
      "number": 44,
      "name": "Marcos Victor",
      "position": "ZAG",
      "age": 24,
      "quality": 82
    },
    {
      "number": 83,
      "name": "Fredi Gomes",
      "position": "ZAG",
      "age": 19,
      "quality": 74
    },
    {
      "number": 46,
      "name": "Luciano Juba",
      "position": "LE",
      "age": 26,
      "quality": 79
    },
    {
      "number": 25,
      "name": "Iago",
      "position": "LE",
      "age": 29,
      "quality": 77
    },
    {
      "number": 66,
      "name": "Ze Guilherme",
      "position": "LE",
      "age": 21,
      "quality": 81
    },
    {
      "number": 2,
      "name": "Gilberto",
      "position": "LD",
      "age": 33,
      "quality": 76
    },
    {
      "number": 31,
      "name": "Roman Gomez",
      "position": "LD",
      "age": 21,
      "quality": 75
    },
    {
      "number": 8,
      "name": "Caio Alexandre",
      "position": "VOL",
      "age": 27,
      "quality": 79
    },
    {
      "number": 14,
      "name": "Erick",
      "position": "VOL",
      "age": 28,
      "quality": 77
    },
    {
      "number": 26,
      "name": "Nicolas Acevedo",
      "position": "VOL",
      "age": 27,
      "quality": 77
    },
    {
      "number": 6,
      "name": "Jean Lucas",
      "position": "MC",
      "age": 27,
      "quality": 80
    },
    {
      "number": 11,
      "name": "Rodrigo Nestor",
      "position": "MC",
      "age": 25,
      "quality": 79
    },
    {
      "number": 10,
      "name": "Everton Ribeiro",
      "position": "MEI",
      "age": 37,
      "quality": 73
    },
    {
      "number": 80,
      "name": "Roger Gabriel",
      "position": "MEI",
      "age": 19,
      "quality": 74
    },
    {
      "number": 16,
      "name": "Erick Pulga",
      "position": "PE",
      "age": 25,
      "quality": 79
    },
    {
      "number": 52,
      "name": "Ruan Pablo",
      "position": "PE",
      "age": 17,
      "quality": 78
    },
    {
      "number": 23,
      "name": "Mateo Sanabria",
      "position": "PE",
      "age": 22,
      "quality": 75
    },
    {
      "number": 99,
      "name": "Cristian Olivera",
      "position": "PD",
      "age": 24,
      "quality": 78
    },
    {
      "number": 15,
      "name": "Michel Araujo",
      "position": "PD",
      "age": 29,
      "quality": 77
    },
    {
      "number": 7,
      "name": "Ademir",
      "position": "PD",
      "age": 31,
      "quality": 75
    },
    {
      "number": 89,
      "name": "Dell",
      "position": "ATA",
      "age": 17,
      "quality": 77
    },
    {
      "number": 12,
      "name": "Willian Jose",
      "position": "ATA",
      "age": 34,
      "quality": 73
    },
    {
      "number": 27,
      "name": "Everaldo",
      "position": "ATA",
      "age": 34,
      "quality": 80
    }
  ],
  "fluminense": [
    {
      "number": 98,
      "name": "Vitor Eudes",
      "position": "GOL",
      "age": 27,
      "quality": 85
    },
    {
      "number": 27,
      "name": "Marcelo Pitaluga",
      "position": "GOL",
      "age": 23,
      "quality": 85
    },
    {
      "number": 1,
      "name": "Fabio",
      "position": "GOL",
      "age": 45,
      "quality": 82
    },
    {
      "number": 22,
      "name": "Juan Pablo Freytes",
      "position": "ZAG",
      "age": 26,
      "quality": 80
    },
    {
      "number": 29,
      "name": "Julian Millan",
      "position": "ZAG",
      "age": 28,
      "quality": 79
    },
    {
      "number": 3,
      "name": "Jemmes",
      "position": "ZAG",
      "age": 26,
      "quality": 79
    },
    {
      "number": 4,
      "name": "Ignacio",
      "position": "ZAG",
      "age": 29,
      "quality": 78
    },
    {
      "number": 21,
      "name": "Igor Rabello",
      "position": "ZAG",
      "age": 31,
      "quality": 77
    },
    {
      "number": 40,
      "name": "Davi Schuindt",
      "position": "ZAG",
      "age": 22,
      "quality": 83
    },
    {
      "number": 13,
      "name": "Guilherme Arana",
      "position": "LE",
      "age": 29,
      "quality": 81
    },
    {
      "number": 6,
      "name": "Rene",
      "position": "LE",
      "age": 33,
      "quality": 83
    },
    {
      "number": 23,
      "name": "Guga",
      "position": "LD",
      "age": 27,
      "quality": 78
    },
    {
      "number": 46,
      "name": "Julio Fidelis",
      "position": "LD",
      "age": 19,
      "quality": 84
    },
    {
      "number": 2,
      "name": "Samuel Xavier",
      "position": "LD",
      "age": 35,
      "quality": 82
    },
    {
      "number": 8,
      "name": "Martinelli",
      "position": "VOL",
      "age": 24,
      "quality": 82
    },
    {
      "number": 5,
      "name": "Facundo Bernal",
      "position": "VOL",
      "age": 22,
      "quality": 79
    },
    {
      "number": 94,
      "name": "Otavio",
      "position": "VOL",
      "age": 32,
      "quality": 77
    },
    {
      "number": 35,
      "name": "Hercules",
      "position": "MC",
      "age": 25,
      "quality": 82
    },
    {
      "number": 16,
      "name": "Nonato",
      "position": "MC",
      "age": 28,
      "quality": 78
    },
    {
      "number": 25,
      "name": "Alisson",
      "position": "MC",
      "age": 32,
      "quality": 77
    },
    {
      "number": 11,
      "name": "Jefferson Savarino",
      "position": "MEI",
      "age": 29,
      "quality": 81
    },
    {
      "number": 32,
      "name": "Luciano Acosta",
      "position": "MEI",
      "age": 31,
      "quality": 79
    },
    {
      "number": 112,
      "name": "David Terans",
      "position": "MEI",
      "age": 31,
      "quality": 77
    },
    {
      "number": 10,
      "name": "Ganso",
      "position": "MEI",
      "age": 36,
      "quality": 82
    },
    {
      "number": 17,
      "name": "Agustin Canobbio",
      "position": "PE",
      "age": 27,
      "quality": 80
    },
    {
      "number": 7,
      "name": "Yeferson Soteldo",
      "position": "PE",
      "age": 28,
      "quality": 79
    },
    {
      "number": 15,
      "name": "Matheus Reis",
      "position": "PE",
      "age": 19,
      "quality": 76
    },
    {
      "number": 28,
      "name": "Riquelme",
      "position": "PD",
      "age": 19,
      "quality": 80
    },
    {
      "number": 90,
      "name": "Kevin Serna",
      "position": "PD",
      "age": 28,
      "quality": 80
    },
    {
      "number": 9,
      "name": "John Kennedy",
      "position": "ATA",
      "age": 23,
      "quality": 81
    },
    {
      "number": 19,
      "name": "Rodrigo Castillo",
      "position": "ATA",
      "age": 27,
      "quality": 80
    },
    {
      "number": 14,
      "name": "German Cano",
      "position": "ATA",
      "age": 38,
      "quality": 82
    }
  ],
  "gremio": [
    {
      "number": 12,
      "name": "Gabriel Grando",
      "position": "GOL",
      "age": 26,
      "quality": 74
    },
    {
      "number": 1,
      "name": "Weverton",
      "position": "GOL",
      "age": 38,
      "quality": 78
    },
    {
      "number": 24,
      "name": "Thiago Beltrame",
      "position": "GOL",
      "age": 22,
      "quality": 72
    },
    {
      "number": 31,
      "name": "Gabriel Menegon",
      "position": "GOL",
      "age": 17,
      "quality": 72
    },
    {
      "number": 3,
      "name": "Wagner Leonardo",
      "position": "ZAG",
      "age": 26,
      "quality": 75
    },
    {
      "number": 44,
      "name": "Viery",
      "position": "ZAG",
      "age": 21,
      "quality": 74
    },
    {
      "number": 53,
      "name": "Gustavo Martins",
      "position": "ZAG",
      "age": 23,
      "quality": 75
    },
    {
      "number": 2,
      "name": "Fabian Balbuena",
      "position": "ZAG",
      "age": 34,
      "quality": 71
    },
    {
      "number": 4,
      "name": "Walter Kannemann",
      "position": "ZAG",
      "age": 35,
      "quality": 78
    },
    {
      "number": 43,
      "name": "Luis Eduardo",
      "position": "ZAG",
      "age": 18,
      "quality": 72
    },
    {
      "number": 23,
      "name": "Marlon",
      "position": "LE",
      "age": 28,
      "quality": 75
    },
    {
      "number": 38,
      "name": "Caio Paulista",
      "position": "LE",
      "age": 27,
      "quality": 74
    },
    {
      "number": 18,
      "name": "Joao Pedro",
      "position": "LD",
      "age": 29,
      "quality": 74
    },
    {
      "number": 7,
      "name": "Cristian Pavon",
      "position": "LD",
      "age": 30,
      "quality": 74
    },
    {
      "number": 14,
      "name": "Marcos Rocha",
      "position": "LD",
      "age": 37,
      "quality": 78
    },
    {
      "number": 33,
      "name": "Leonel Perez",
      "position": "VOL",
      "age": 21,
      "quality": 75
    },
    {
      "number": 19,
      "name": "Erick Noriega",
      "position": "VOL",
      "age": 24,
      "quality": 75
    },
    {
      "number": 20,
      "name": "Mathias Villasanti",
      "position": "VOL",
      "age": 29,
      "quality": 75
    },
    {
      "number": 17,
      "name": "Dodi",
      "position": "VOL",
      "age": 30,
      "quality": 80
    },
    {
      "number": 5,
      "name": "Juan Nardoni",
      "position": "MC",
      "age": 23,
      "quality": 77
    },
    {
      "number": 8,
      "name": "Arthur Melo",
      "position": "MC",
      "age": 29,
      "quality": 75
    },
    {
      "number": 39,
      "name": "Tiaguinho",
      "position": "MC",
      "age": 18,
      "quality": 80
    },
    {
      "number": 37,
      "name": "Gabriel Mec",
      "position": "MEI",
      "age": 18,
      "quality": 77
    },
    {
      "number": 11,
      "name": "Miguel Monsalve",
      "position": "MEI",
      "age": 22,
      "quality": 74
    },
    {
      "number": 65,
      "name": "Riquelme",
      "position": "MEI",
      "age": 19,
      "quality": 74
    },
    {
      "number": 9,
      "name": "Francis Amuzu",
      "position": "PE",
      "age": 26,
      "quality": 77
    },
    {
      "number": 10,
      "name": "Willian",
      "position": "PE",
      "age": 37,
      "quality": 78
    },
    {
      "number": 21,
      "name": "Tete",
      "position": "PD",
      "age": 26,
      "quality": 77
    },
    {
      "number": 99,
      "name": "Jose Enamorado",
      "position": "PD",
      "age": 27,
      "quality": 75
    },
    {
      "number": 47,
      "name": "Roger",
      "position": "PD",
      "age": 18,
      "quality": 80
    },
    {
      "number": 95,
      "name": "Carlos Vinicius",
      "position": "ATA",
      "age": 31,
      "quality": 76
    },
    {
      "number": 77,
      "name": "Andre Henrique",
      "position": "ATA",
      "age": 24,
      "quality": 75
    },
    {
      "number": 22,
      "name": "Martin Braithwaite",
      "position": "ATA",
      "age": 34,
      "quality": 71
    }
  ],
  "vasco": [
    {
      "number": 1,
      "name": "Leo Jardim",
      "position": "GOL",
      "age": 31,
      "quality": 76
    },
    {
      "number": 13,
      "name": "Daniel Fuzato",
      "position": "GOL",
      "age": 28,
      "quality": 81
    },
    {
      "number": 37,
      "name": "Pablo",
      "position": "GOL",
      "age": 23,
      "quality": 81
    },
    {
      "number": 30,
      "name": "Robert Renan",
      "position": "ZAG",
      "age": 22,
      "quality": 76
    },
    {
      "number": 46,
      "name": "Carlos Cuesta",
      "position": "ZAG",
      "age": 27,
      "quality": 77
    },
    {
      "number": 4,
      "name": "Alan Saldivia",
      "position": "ZAG",
      "age": 24,
      "quality": 74
    },
    {
      "number": 43,
      "name": "Lucas Freitas",
      "position": "ZAG",
      "age": 25,
      "quality": 74
    },
    {
      "number": 64,
      "name": "Walace Falcao",
      "position": "ZAG",
      "age": 21,
      "quality": 71
    },
    {
      "number": 66,
      "name": "Cuiabano",
      "position": "LE",
      "age": 23,
      "quality": 77
    },
    {
      "number": 6,
      "name": "Lucas Piton",
      "position": "LE",
      "age": 25,
      "quality": 77
    },
    {
      "number": 96,
      "name": "Paulo Henrique",
      "position": "LD",
      "age": 29,
      "quality": 76
    },
    {
      "number": 2,
      "name": "Jose Luis Rodriguez",
      "position": "LD",
      "age": 29,
      "quality": 74
    },
    {
      "number": 88,
      "name": "Cauan Barros",
      "position": "VOL",
      "age": 22,
      "quality": 74
    },
    {
      "number": 23,
      "name": "Thiago Mendes",
      "position": "VOL",
      "age": 34,
      "quality": 71
    },
    {
      "number": 85,
      "name": "Mateus Carvalho",
      "position": "VOL",
      "age": 24,
      "quality": 74
    },
    {
      "number": 8,
      "name": "Jair",
      "position": "VOL",
      "age": 31,
      "quality": 73
    },
    {
      "number": 25,
      "name": "Hugo Moura",
      "position": "VOL",
      "age": 28,
      "quality": 74
    },
    {
      "number": 107,
      "name": "Lucas Eduardo",
      "position": "VOL",
      "age": 22,
      "quality": 79
    },
    {
      "number": 98,
      "name": "JP",
      "position": "MC",
      "age": 21,
      "quality": 73
    },
    {
      "number": 3,
      "name": "Tche Tche",
      "position": "MC",
      "age": 33,
      "quality": 73
    },
    {
      "number": 9,
      "name": "Matheus Franca",
      "position": "MEI",
      "age": 22,
      "quality": 76
    },
    {
      "number": 10,
      "name": "Johan Rojas",
      "position": "MEI",
      "age": 23,
      "quality": 75
    },
    {
      "number": 11,
      "name": "Andres Gomez",
      "position": "PE",
      "age": 23,
      "quality": 77
    },
    {
      "number": 7,
      "name": "David",
      "position": "PE",
      "age": 30,
      "quality": 74
    },
    {
      "number": 17,
      "name": "Nuno Moreira",
      "position": "PD",
      "age": 26,
      "quality": 76
    },
    {
      "number": 18,
      "name": "Marino Hinestroza",
      "position": "PD",
      "age": 23,
      "quality": 76
    },
    {
      "number": 28,
      "name": "Adson",
      "position": "PD",
      "age": 25,
      "quality": 75
    },
    {
      "number": 20,
      "name": "Brenner",
      "position": "ATA",
      "age": 26,
      "quality": 75
    },
    {
      "number": 77,
      "name": "Claudio Spinelli",
      "position": "ATA",
      "age": 29,
      "quality": 74
    }
  ],
  "santos": [
    {
      "number": 77,
      "name": "Gabriel Brazao",
      "position": "GOL",
      "age": 25,
      "quality": 77
    },
    {
      "number": 1,
      "name": "Diogenes",
      "position": "GOL",
      "age": 25,
      "quality": 80
    },
    {
      "number": 67,
      "name": "Rodrigo Falcao",
      "position": "GOL",
      "age": 21,
      "quality": 71
    },
    {
      "number": 4,
      "name": "Lucas Verissimo",
      "position": "ZAG",
      "age": 30,
      "quality": 75
    },
    {
      "number": 98,
      "name": "Adonis Frias",
      "position": "ZAG",
      "age": 28,
      "quality": 74
    },
    {
      "number": 2,
      "name": "Ze Ivaldo",
      "position": "ZAG",
      "age": 29,
      "quality": 73
    },
    {
      "number": 14,
      "name": "Luan Peres",
      "position": "ZAG",
      "age": 31,
      "quality": 78
    },
    {
      "number": 97,
      "name": "Alex",
      "position": "ZAG",
      "age": 27,
      "quality": 79
    },
    {
      "number": 26,
      "name": "Joao Ananias",
      "position": "ZAG",
      "age": 19,
      "quality": 71
    },
    {
      "number": 3,
      "name": "Vinicius Lira",
      "position": "LE",
      "age": 18,
      "quality": 74
    },
    {
      "number": 31,
      "name": "Gonzalo Escobar",
      "position": "LE",
      "age": 29,
      "quality": 73
    },
    {
      "number": 12,
      "name": "Mayke",
      "position": "LD",
      "age": 33,
      "quality": 72
    },
    {
      "number": 18,
      "name": "Igor Vinicius",
      "position": "LD",
      "age": 29,
      "quality": 73
    },
    {
      "number": 28,
      "name": "Christian Oliva",
      "position": "VOL",
      "age": 29,
      "quality": 73
    },
    {
      "number": 15,
      "name": "Willian Arao",
      "position": "VOL",
      "age": 34,
      "quality": 70
    },
    {
      "number": 5,
      "name": "Joao Schmidt",
      "position": "VOL",
      "age": 32,
      "quality": 78
    },
    {
      "number": 8,
      "name": "Tomas Rincon",
      "position": "VOL",
      "age": 38,
      "quality": 77
    },
    {
      "number": 48,
      "name": "Gustavinho",
      "position": "VOL",
      "age": 21,
      "quality": 70
    },
    {
      "number": 25,
      "name": "Gabriel Menino",
      "position": "MC",
      "age": 25,
      "quality": 76
    },
    {
      "number": 49,
      "name": "Gabriel Bontempo",
      "position": "MC",
      "age": 21,
      "quality": 74
    },
    {
      "number": 6,
      "name": "Ze Rafael",
      "position": "MC",
      "age": 32,
      "quality": 72
    },
    {
      "number": 10,
      "name": "Neymar",
      "position": "MEI",
      "age": 34,
      "quality": 74
    },
    {
      "number": 30,
      "name": "Miguelito",
      "position": "MEI",
      "age": 22,
      "quality": 74
    },
    {
      "number": 16,
      "name": "Thaciano",
      "position": "MEI",
      "age": 30,
      "quality": 73
    },
    {
      "number": 22,
      "name": "Alvaro Barreal",
      "position": "PE",
      "age": 25,
      "quality": 76
    },
    {
      "number": 21,
      "name": "Moises",
      "position": "PE",
      "age": 29,
      "quality": 73
    },
    {
      "number": 47,
      "name": "Mateus Xavier",
      "position": "PE",
      "age": 18,
      "quality": 79
    },
    {
      "number": 32,
      "name": "Benjamin Rollheiser",
      "position": "PD",
      "age": 26,
      "quality": 76
    },
    {
      "number": 7,
      "name": "Robinho Junior",
      "position": "PD",
      "age": 18,
      "quality": 74
    },
    {
      "number": 119,
      "name": "Enzo Boer",
      "position": "PD",
      "age": 21,
      "quality": 70
    },
    {
      "number": 11,
      "name": "Rony",
      "position": "ATA",
      "age": 30,
      "quality": 75
    },
    {
      "number": 9,
      "name": "Gabriel Barbosa",
      "position": "ATA",
      "age": 29,
      "quality": 74
    },
    {
      "number": 19,
      "name": "Lautaro Diaz",
      "position": "ATA",
      "age": 27,
      "quality": 73
    }
  ],
  "bragantino": [
    {
      "number": 1,
      "name": "Cleiton",
      "position": "GOL",
      "age": 28,
      "quality": 75
    },
    {
      "number": 18,
      "name": "Tiago Volpi",
      "position": "GOL",
      "age": 35,
      "quality": 77
    },
    {
      "number": 37,
      "name": "Fabricio",
      "position": "GOL",
      "age": 25,
      "quality": 80
    },
    {
      "number": 24,
      "name": "Fernando Costa",
      "position": "GOL",
      "age": 22,
      "quality": 71
    },
    {
      "number": 56,
      "name": "Gustavo Reis",
      "position": "GOL",
      "age": 20,
      "quality": 71
    },
    {
      "number": 2,
      "name": "Guzman Rodriguez",
      "position": "ZAG",
      "age": 26,
      "quality": 74
    },
    {
      "number": 14,
      "name": "Pedro Henrique",
      "position": "ZAG",
      "age": 30,
      "quality": 74
    },
    {
      "number": 16,
      "name": "Gustavo Marques",
      "position": "ZAG",
      "age": 24,
      "quality": 74
    },
    {
      "number": 4,
      "name": "Alix",
      "position": "ZAG",
      "age": 26,
      "quality": 73
    },
    {
      "number": 3,
      "name": "Eduardo",
      "position": "ZAG",
      "age": 28,
      "quality": 79
    },
    {
      "number": 29,
      "name": "Juninho Capixaba",
      "position": "LE",
      "age": 28,
      "quality": 75
    },
    {
      "number": 12,
      "name": "Vanderlan",
      "position": "LE",
      "age": 23,
      "quality": 74
    },
    {
      "number": 51,
      "name": "Caue Nascimento",
      "position": "LE",
      "age": 19,
      "quality": 71
    },
    {
      "number": 23,
      "name": "Agustin Sant'Anna",
      "position": "LD",
      "age": 28,
      "quality": 74
    },
    {
      "number": 34,
      "name": "Jose Andres Hurtado",
      "position": "LD",
      "age": 24,
      "quality": 74
    },
    {
      "number": 5,
      "name": "Fabinho",
      "position": "VOL",
      "age": 24,
      "quality": 75
    },
    {
      "number": 35,
      "name": "Matheus Fernandes",
      "position": "VOL",
      "age": 27,
      "quality": 73
    },
    {
      "number": 6,
      "name": "Gabriel",
      "position": "VOL",
      "age": 33,
      "quality": 72
    },
    {
      "number": 15,
      "name": "Ignacio Sosa",
      "position": "MC",
      "age": 22,
      "quality": 74
    },
    {
      "number": 7,
      "name": "Eric Ramires",
      "position": "MC",
      "age": 25,
      "quality": 74
    },
    {
      "number": 22,
      "name": "Gustavo Neves",
      "position": "MC",
      "age": 22,
      "quality": 73
    },
    {
      "number": 25,
      "name": "Praxedes",
      "position": "MC",
      "age": 24,
      "quality": 73
    },
    {
      "number": 80,
      "name": "Joao Neto",
      "position": "MC",
      "age": 22,
      "quality": 70
    },
    {
      "number": 20,
      "name": "Rodriguinho",
      "position": "MEI",
      "age": 22,
      "quality": 74
    },
    {
      "number": 114,
      "name": "Bruninho",
      "position": "MEI",
      "age": 23,
      "quality": 73
    },
    {
      "number": 57,
      "name": "Marcelinho Braz",
      "position": "MEI",
      "age": 21,
      "quality": 70
    },
    {
      "number": 17,
      "name": "Vinicinho",
      "position": "PE",
      "age": 22,
      "quality": 73
    },
    {
      "number": 30,
      "name": "Henry Mosquera",
      "position": "PE",
      "age": 24,
      "quality": 74
    },
    {
      "number": 27,
      "name": "Davi Gomes",
      "position": "PE",
      "age": 20,
      "quality": 79
    },
    {
      "number": 21,
      "name": "Lucas Barbosa",
      "position": "PD",
      "age": 25,
      "quality": 75
    },
    {
      "number": 32,
      "name": "Jose Herrera",
      "position": "PD",
      "age": 23,
      "quality": 74
    },
    {
      "number": 9,
      "name": "Isidro Pitta",
      "position": "ATA",
      "age": 26,
      "quality": 76
    },
    {
      "number": 11,
      "name": "Fernando",
      "position": "ATA",
      "age": 27,
      "quality": 73
    },
    {
      "number": 8,
      "name": "Eduardo Sasha",
      "position": "ATA",
      "age": 34,
      "quality": 70
    },
    {
      "number": 124,
      "name": "Gabriel Novaes",
      "position": "ATA",
      "age": 27,
      "quality": 79
    }
  ],
  "atletico-mg": [
    {
      "number": 22,
      "name": "Everson",
      "position": "GOL",
      "age": 35,
      "quality": 76
    },
    {
      "number": 46,
      "name": "Pedro Cobra",
      "position": "GOL",
      "age": 19,
      "quality": 84
    },
    {
      "number": 1,
      "name": "Gabriel Delfim",
      "position": "GOL",
      "age": 23,
      "quality": 85
    },
    {
      "number": 31,
      "name": "Robert",
      "position": "GOL",
      "age": 21,
      "quality": 76
    },
    {
      "number": 13,
      "name": "Lyanco",
      "position": "ZAG",
      "age": 29,
      "quality": 80
    },
    {
      "number": 4,
      "name": "Ruan",
      "position": "ZAG",
      "age": 26,
      "quality": 79
    },
    {
      "number": 6,
      "name": "Junior Alonso",
      "position": "ZAG",
      "age": 33,
      "quality": 77
    },
    {
      "number": 3,
      "name": "Ivan Roman",
      "position": "ZAG",
      "age": 19,
      "quality": 77
    },
    {
      "number": 14,
      "name": "Vitor Hugo",
      "position": "ZAG",
      "age": 34,
      "quality": 82
    },
    {
      "number": 34,
      "name": "Samuel",
      "position": "ZAG",
      "age": 20,
      "quality": 76
    },
    {
      "number": 40,
      "name": "Vitao",
      "position": "ZAG",
      "age": 18,
      "quality": 76
    },
    {
      "number": 16,
      "name": "Renan Lodi",
      "position": "LE",
      "age": 28,
      "quality": 82
    },
    {
      "number": 36,
      "name": "Kaua Pascini",
      "position": "LE",
      "age": 18,
      "quality": 76
    },
    {
      "number": 2,
      "name": "Natanael",
      "position": "LD",
      "age": 24,
      "quality": 80
    },
    {
      "number": 23,
      "name": "Angelo Preciado",
      "position": "LD",
      "age": 28,
      "quality": 79
    },
    {
      "number": 32,
      "name": "Luis Gustavo",
      "position": "LD",
      "age": 20,
      "quality": 76
    },
    {
      "number": 5,
      "name": "Alexsander",
      "position": "VOL",
      "age": 22,
      "quality": 79
    },
    {
      "number": 25,
      "name": "Tomas Perez",
      "position": "VOL",
      "age": 20,
      "quality": 79
    },
    {
      "number": 20,
      "name": "Patrick",
      "position": "VOL",
      "age": 22,
      "quality": 77
    },
    {
      "number": 35,
      "name": "Igor Toledo",
      "position": "VOL",
      "age": 20,
      "quality": 76
    },
    {
      "number": 30,
      "name": "Victor Hugo",
      "position": "MC",
      "age": 21,
      "quality": 79
    },
    {
      "number": 21,
      "name": "Alan Franco",
      "position": "MC",
      "age": 27,
      "quality": 80
    },
    {
      "number": 8,
      "name": "Maycon",
      "position": "MC",
      "age": 28,
      "quality": 78
    },
    {
      "number": 39,
      "name": "Mamady Cisse",
      "position": "MC",
      "age": 18,
      "quality": 77
    },
    {
      "number": 38,
      "name": "Indio",
      "position": "MC",
      "age": 18,
      "quality": 76
    },
    {
      "number": 10,
      "name": "Gustavo Scarpa",
      "position": "MEI",
      "age": 32,
      "quality": 79
    },
    {
      "number": 17,
      "name": "Igor Gomes",
      "position": "MEI",
      "age": 27,
      "quality": 79
    },
    {
      "number": 19,
      "name": "Reinier",
      "position": "MEI",
      "age": 24,
      "quality": 78
    },
    {
      "number": 48,
      "name": "Mateus Iseppe",
      "position": "MEI",
      "age": 20,
      "quality": 84
    },
    {
      "number": 28,
      "name": "Tomas Cuello",
      "position": "PE",
      "age": 26,
      "quality": 80
    },
    {
      "number": 92,
      "name": "Dudu",
      "position": "PE",
      "age": 34,
      "quality": 75
    },
    {
      "number": 11,
      "name": "Bernard",
      "position": "PE",
      "age": 33,
      "quality": 83
    },
    {
      "number": 27,
      "name": "Alan Minda",
      "position": "PD",
      "age": 22,
      "quality": 78
    },
    {
      "number": 29,
      "name": "Caua Soares",
      "position": "ATA",
      "age": 17,
      "quality": 76
    },
    {
      "number": 9,
      "name": "Mateo Cassierra",
      "position": "ATA",
      "age": 29,
      "quality": 81
    },
    {
      "number": 7,
      "name": "Hulk",
      "position": "ATA",
      "age": 39,
      "quality": 75
    }
  ],
  "sao-paulo": [
    {
      "number": 31,
      "name": "Carlos Coronel",
      "position": "GOL",
      "age": 29,
      "quality": 78
    },
    {
      "number": 23,
      "name": "Rafael",
      "position": "GOL",
      "age": 36,
      "quality": 82
    },
    {
      "number": 50,
      "name": "Young",
      "position": "GOL",
      "age": 24,
      "quality": 85
    },
    {
      "number": 52,
      "name": "Felipe Preis",
      "position": "GOL",
      "age": 20,
      "quality": 76
    },
    {
      "number": 28,
      "name": "Alan Franco",
      "position": "ZAG",
      "age": 29,
      "quality": 79
    },
    {
      "number": 4,
      "name": "Matheus Doria",
      "position": "ZAG",
      "age": 31,
      "quality": 77
    },
    {
      "number": 2,
      "name": "Rafael Toloi",
      "position": "ZAG",
      "age": 35,
      "quality": 75
    },
    {
      "number": 35,
      "name": "Sabino",
      "position": "ZAG",
      "age": 29,
      "quality": 78
    },
    {
      "number": 98,
      "name": "Matheus Belem",
      "position": "ZAG",
      "age": 23,
      "quality": 84
    },
    {
      "number": 5,
      "name": "Robert Arboleda",
      "position": "ZAG",
      "age": 34,
      "quality": 82
    },
    {
      "number": 13,
      "name": "Enzo Diaz",
      "position": "LE",
      "age": 30,
      "quality": 79
    },
    {
      "number": 18,
      "name": "Wendell",
      "position": "LE",
      "age": 32,
      "quality": 77
    },
    {
      "number": 56,
      "name": "Nicolas",
      "position": "LE",
      "age": 19,
      "quality": 76
    },
    {
      "number": 42,
      "name": "Maik",
      "position": "LD",
      "age": 21,
      "quality": 77
    },
    {
      "number": 15,
      "name": "Joao Moreira",
      "position": "LD",
      "age": 21,
      "quality": 77
    },
    {
      "number": 19,
      "name": "Lucas Ramon",
      "position": "LD",
      "age": 32,
      "quality": 83
    },
    {
      "number": 21,
      "name": "Cedric Soares",
      "position": "LD",
      "age": 34,
      "quality": 82
    },
    {
      "number": 40,
      "name": "Igor Felisberto",
      "position": "LD",
      "age": 19,
      "quality": 76
    },
    {
      "number": 29,
      "name": "Pablo Maia",
      "position": "VOL",
      "age": 24,
      "quality": 80
    },
    {
      "number": 33,
      "name": "Luan",
      "position": "VOL",
      "age": 26,
      "quality": 78
    },
    {
      "number": 30,
      "name": "Felipe Negrucci",
      "position": "VOL",
      "age": 21,
      "quality": 83
    },
    {
      "number": 38,
      "name": "Hugo Leonardo",
      "position": "VOL",
      "age": 22,
      "quality": 75
    },
    {
      "number": 8,
      "name": "Marcos Antonio",
      "position": "MC",
      "age": 25,
      "quality": 82
    },
    {
      "number": 16,
      "name": "Damian Bobadilla",
      "position": "MC",
      "age": 24,
      "quality": 80
    },
    {
      "number": 94,
      "name": "Danielzinho",
      "position": "MC",
      "age": 31,
      "quality": 77
    },
    {
      "number": 48,
      "name": "Djhordney",
      "position": "MC",
      "age": 18,
      "quality": 76
    },
    {
      "number": 80,
      "name": "Cauly",
      "position": "MEI",
      "age": 30,
      "quality": 79
    },
    {
      "number": 46,
      "name": "Pedro Ferreira",
      "position": "MEI",
      "age": 19,
      "quality": 76
    },
    {
      "number": 11,
      "name": "Ferreirinha",
      "position": "PE",
      "age": 28,
      "quality": 80
    },
    {
      "number": 45,
      "name": "Lucca",
      "position": "PE",
      "age": 18,
      "quality": 79
    },
    {
      "number": 34,
      "name": "Tete",
      "position": "PE",
      "age": 19,
      "quality": 76
    },
    {
      "number": 37,
      "name": "Artur",
      "position": "PD",
      "age": 28,
      "quality": 81
    },
    {
      "number": 14,
      "name": "Gonzalo Tapia",
      "position": "PD",
      "age": 24,
      "quality": 79
    },
    {
      "number": 7,
      "name": "Lucas Moura",
      "position": "PD",
      "age": 33,
      "quality": 78
    },
    {
      "number": 49,
      "name": "Ryan Francisco",
      "position": "ATA",
      "age": 19,
      "quality": 79
    },
    {
      "number": 17,
      "name": "Andre Silva",
      "position": "ATA",
      "age": 28,
      "quality": 79
    },
    {
      "number": 9,
      "name": "Jonathan Calleri",
      "position": "ATA",
      "age": 32,
      "quality": 77
    },
    {
      "number": 10,
      "name": "Luciano",
      "position": "ATA",
      "age": 32,
      "quality": 77
    },
    {
      "number": 39,
      "name": "Paulinho",
      "position": "ATA",
      "age": 20,
      "quality": 76
    }
  ],
  "internacional": [
    {
      "number": 24,
      "name": "Anthoni",
      "position": "GOL",
      "age": 24,
      "quality": 76
    },
    {
      "number": 1,
      "name": "Sergio Rochet",
      "position": "GOL",
      "age": 33,
      "quality": 74
    },
    {
      "number": 22,
      "name": "Kauan",
      "position": "GOL",
      "age": 23,
      "quality": 73
    },
    {
      "number": 41,
      "name": "Victor Gabriel",
      "position": "ZAG",
      "age": 22,
      "quality": 75
    },
    {
      "number": 4,
      "name": "Felix Torres",
      "position": "ZAG",
      "age": 29,
      "quality": 74
    },
    {
      "number": 18,
      "name": "Juninho",
      "position": "ZAG",
      "age": 31,
      "quality": 79
    },
    {
      "number": 20,
      "name": "Clayton",
      "position": "ZAG",
      "age": 26,
      "quality": 80
    },
    {
      "number": 25,
      "name": "Gabriel Mercado",
      "position": "ZAG",
      "age": 39,
      "quality": 78
    },
    {
      "number": 26,
      "name": "Alexandro Bernabei",
      "position": "LE",
      "age": 25,
      "quality": 76
    },
    {
      "number": 6,
      "name": "Matheus Bahia",
      "position": "LE",
      "age": 26,
      "quality": 75
    },
    {
      "number": 15,
      "name": "Bruno Gomes",
      "position": "LD",
      "age": 25,
      "quality": 76
    },
    {
      "number": 35,
      "name": "Braian Aguirre",
      "position": "LD",
      "age": 25,
      "quality": 75
    },
    {
      "number": 5,
      "name": "Rodrigo Villagra",
      "position": "VOL",
      "age": 25,
      "quality": 75
    },
    {
      "number": 29,
      "name": "Thiago Maia",
      "position": "VOL",
      "age": 29,
      "quality": 75
    },
    {
      "number": 16,
      "name": "Ronaldo",
      "position": "VOL",
      "age": 29,
      "quality": 74
    },
    {
      "number": 36,
      "name": "Richard",
      "position": "VOL",
      "age": 32,
      "quality": 79
    },
    {
      "number": 33,
      "name": "Benjamin",
      "position": "VOL",
      "age": 19,
      "quality": 72
    },
    {
      "number": 14,
      "name": "Alan Rodriguez",
      "position": "MC",
      "age": 26,
      "quality": 75
    },
    {
      "number": 27,
      "name": "Paulinho Paula",
      "position": "MC",
      "age": 29,
      "quality": 74
    },
    {
      "number": 8,
      "name": "Bruno Henrique",
      "position": "MC",
      "age": 36,
      "quality": 78
    },
    {
      "number": 10,
      "name": "Alan Patrick",
      "position": "MEI",
      "age": 34,
      "quality": 72
    },
    {
      "number": 31,
      "name": "Allex",
      "position": "MEI",
      "age": 20,
      "quality": 73
    },
    {
      "number": 37,
      "name": "Yago Noal",
      "position": "MEI",
      "age": 19,
      "quality": 80
    },
    {
      "number": 28,
      "name": "Vitinho",
      "position": "PE",
      "age": 27,
      "quality": 76
    },
    {
      "number": 7,
      "name": "Johan Carbonero",
      "position": "PE",
      "age": 26,
      "quality": 75
    },
    {
      "number": 11,
      "name": "Kayky",
      "position": "PD",
      "age": 22,
      "quality": 75
    },
    {
      "number": 17,
      "name": "Bruno Tabata",
      "position": "PD",
      "age": 29,
      "quality": 74
    },
    {
      "number": 19,
      "name": "Rafael Borre",
      "position": "ATA",
      "age": 30,
      "quality": 75
    },
    {
      "number": 9,
      "name": "Alerrandro",
      "position": "ATA",
      "age": 26,
      "quality": 75
    },
    {
      "number": 48,
      "name": "Raykkonen",
      "position": "ATA",
      "age": 17,
      "quality": 73
    }
  ],
  "athletico-pr": [
    {
      "number": 1,
      "name": "Mycael",
      "position": "GOL",
      "age": 22,
      "quality": 76
    },
    {
      "number": 23,
      "name": "Santos",
      "position": "GOL",
      "age": 36,
      "quality": 80
    },
    {
      "number": 42,
      "name": "Matheus Soares",
      "position": "GOL",
      "age": 21,
      "quality": 74
    },
    {
      "number": 3,
      "name": "Leo",
      "position": "ZAG",
      "age": 30,
      "quality": 76
    },
    {
      "number": 13,
      "name": "Carlos Teran",
      "position": "ZAG",
      "age": 25,
      "quality": 76
    },
    {
      "number": 33,
      "name": "Juan Felipe Aguirre",
      "position": "ZAG",
      "age": 29,
      "quality": 82
    },
    {
      "number": 4,
      "name": "Arthur Dias",
      "position": "ZAG",
      "age": 19,
      "quality": 82
    },
    {
      "number": 37,
      "name": "Lucas Esquivel",
      "position": "LE",
      "age": 24,
      "quality": 77
    },
    {
      "number": 6,
      "name": "Leo Derik",
      "position": "LE",
      "age": 20,
      "quality": 75
    },
    {
      "number": 29,
      "name": "Gaston Benavidez",
      "position": "LD",
      "age": 30,
      "quality": 77
    },
    {
      "number": 2,
      "name": "Gilberto Junior",
      "position": "LD",
      "age": 21,
      "quality": 75
    },
    {
      "number": 101,
      "name": "Dudu",
      "position": "LD",
      "age": 28,
      "quality": 82
    },
    {
      "number": 14,
      "name": "Luiz Gustavo",
      "position": "VOL",
      "age": 38,
      "quality": 80
    },
    {
      "number": 27,
      "name": "Juan Portilla",
      "position": "MC",
      "age": 27,
      "quality": 77
    },
    {
      "number": 8,
      "name": "Joao Cruz",
      "position": "MC",
      "age": 19,
      "quality": 76
    },
    {
      "number": 5,
      "name": "Felipinho",
      "position": "MC",
      "age": 24,
      "quality": 76
    },
    {
      "number": 16,
      "name": "Jadson",
      "position": "MC",
      "age": 32,
      "quality": 75
    },
    {
      "number": 17,
      "name": "Alejandro Garcia",
      "position": "MC",
      "age": 25,
      "quality": 82
    },
    {
      "number": 10,
      "name": "Bruno Zapelli",
      "position": "MEI",
      "age": 23,
      "quality": 78
    },
    {
      "number": 47,
      "name": "Chiqueti",
      "position": "MEI",
      "age": 20,
      "quality": 77
    },
    {
      "number": 53,
      "name": "Dudu",
      "position": "MEI",
      "age": 20,
      "quality": 76
    },
    {
      "number": 20,
      "name": "Julimar",
      "position": "PE",
      "age": 25,
      "quality": 76
    },
    {
      "number": 11,
      "name": "Isaac",
      "position": "PE",
      "age": 22,
      "quality": 75
    },
    {
      "number": 7,
      "name": "Stiven Mendoza",
      "position": "PE",
      "age": 33,
      "quality": 81
    },
    {
      "number": 114,
      "name": "Daniel Aguilar",
      "position": "PE",
      "age": 22,
      "quality": 73
    },
    {
      "number": 48,
      "name": "Bruninho",
      "position": "PD",
      "age": 17,
      "quality": 76
    },
    {
      "number": 21,
      "name": "Leozinho",
      "position": "PD",
      "age": 27,
      "quality": 82
    },
    {
      "number": 9,
      "name": "Kevin Viveros",
      "position": "ATA",
      "age": 26,
      "quality": 77
    },
    {
      "number": 70,
      "name": "Renan Peixoto",
      "position": "ATA",
      "age": 26,
      "quality": 76
    },
    {
      "number": 50,
      "name": "Renan Viana",
      "position": "ATA",
      "age": 23,
      "quality": 82
    }
  ],
  "vitoria": [
    {
      "number": 1,
      "name": "Lucas Arcanjo",
      "position": "GOL",
      "age": 27,
      "quality": 69
    },
    {
      "number": 22,
      "name": "Gabriel",
      "position": "GOL",
      "age": 33,
      "quality": 74
    },
    {
      "number": 35,
      "name": "Fintelman",
      "position": "GOL",
      "age": 24,
      "quality": 75
    },
    {
      "number": 71,
      "name": "Yuri Sena",
      "position": "GOL",
      "age": 25,
      "quality": 67
    },
    {
      "number": 5,
      "name": "Riccieli",
      "position": "ZAG",
      "age": 27,
      "quality": 68
    },
    {
      "number": 25,
      "name": "Caca",
      "position": "ZAG",
      "age": 27,
      "quality": 68
    },
    {
      "number": 43,
      "name": "Edu Ribeiro",
      "position": "ZAG",
      "age": 25,
      "quality": 74
    },
    {
      "number": 4,
      "name": "Camutanga",
      "position": "ZAG",
      "age": 32,
      "quality": 73
    },
    {
      "number": 77,
      "name": "Neris",
      "position": "ZAG",
      "age": 33,
      "quality": 73
    },
    {
      "number": 36,
      "name": "Luan Candido",
      "position": "LE",
      "age": 25,
      "quality": 69
    },
    {
      "number": 13,
      "name": "Ramon",
      "position": "LE",
      "age": 25,
      "quality": 68
    },
    {
      "number": 83,
      "name": "Jamerson",
      "position": "LE",
      "age": 27,
      "quality": 74
    },
    {
      "number": 2,
      "name": "Claudinho",
      "position": "LD",
      "age": 25,
      "quality": 68
    },
    {
      "number": 45,
      "name": "Nathan Mendes",
      "position": "LD",
      "age": 23,
      "quality": 68
    },
    {
      "number": 98,
      "name": "Mateus Silva",
      "position": "LD",
      "age": 27,
      "quality": 74
    },
    {
      "number": 44,
      "name": "Baralhas",
      "position": "VOL",
      "age": 27,
      "quality": 68
    },
    {
      "number": 16,
      "name": "Ruben Ismael",
      "position": "VOL",
      "age": 27,
      "quality": 68
    },
    {
      "number": 8,
      "name": "Ronald",
      "position": "VOL",
      "age": 28,
      "quality": 74
    },
    {
      "number": 21,
      "name": "Dudu",
      "position": "VOL",
      "age": 26,
      "quality": 74
    },
    {
      "number": 95,
      "name": "Caique Goncalves",
      "position": "VOL",
      "age": 30,
      "quality": 74
    },
    {
      "number": 88,
      "name": "Ze Vitor",
      "position": "MC",
      "age": 26,
      "quality": 66
    },
    {
      "number": 10,
      "name": "Matheuzinho",
      "position": "MEI",
      "age": 28,
      "quality": 69
    },
    {
      "number": 17,
      "name": "Aitor Cantalapiedra",
      "position": "MEI",
      "age": 30,
      "quality": 68
    },
    {
      "number": 6,
      "name": "Emmanuel Martinez",
      "position": "MEI",
      "age": 31,
      "quality": 67
    },
    {
      "number": 62,
      "name": "Pablo",
      "position": "MEI",
      "age": 22,
      "quality": 73
    },
    {
      "number": 12,
      "name": "Diego Tarzia",
      "position": "PE",
      "age": 23,
      "quality": 68
    },
    {
      "number": 116,
      "name": "Lucas Braga",
      "position": "PE",
      "age": 29,
      "quality": 74
    },
    {
      "number": 19,
      "name": "Kike Saverio",
      "position": "PE",
      "age": 26,
      "quality": 74
    },
    {
      "number": 28,
      "name": "Anderson Pato",
      "position": "PE",
      "age": 23,
      "quality": 66
    },
    {
      "number": 91,
      "name": "Rene",
      "position": "PE",
      "age": 22,
      "quality": 65
    },
    {
      "number": 33,
      "name": "Erick",
      "position": "PD",
      "age": 28,
      "quality": 68
    },
    {
      "number": 20,
      "name": "Lucas Silva",
      "position": "PD",
      "age": 26,
      "quality": 74
    },
    {
      "number": 7,
      "name": "Marinho",
      "position": "PD",
      "age": 35,
      "quality": 72
    },
    {
      "number": 11,
      "name": "Osvaldo",
      "position": "PD",
      "age": 39,
      "quality": 72
    },
    {
      "number": 9,
      "name": "Pedro Henrique",
      "position": "ATA",
      "age": 29,
      "quality": 68
    },
    {
      "number": 79,
      "name": "Renato Kayzer",
      "position": "ATA",
      "age": 30,
      "quality": 68
    },
    {
      "number": 23,
      "name": "Fabri",
      "position": "ATA",
      "age": 25,
      "quality": 74
    },
    {
      "number": 31,
      "name": "Renzo Lopez",
      "position": "ATA",
      "age": 32,
      "quality": 73
    }
  ],
  "coritiba": [
    {
      "number": 1,
      "name": "Pedro Morisco",
      "position": "GOL",
      "age": 22,
      "quality": 68
    },
    {
      "number": 13,
      "name": "Keiller",
      "position": "GOL",
      "age": 29,
      "quality": 74
    },
    {
      "number": 12,
      "name": "Pedro Rangel",
      "position": "GOL",
      "age": 25,
      "quality": 74
    },
    {
      "number": 67,
      "name": "Benassi",
      "position": "GOL",
      "age": 22,
      "quality": 73
    },
    {
      "number": 87,
      "name": "Gabriel Leite",
      "position": "GOL",
      "age": 38,
      "quality": 63
    },
    {
      "number": 55,
      "name": "Jacy",
      "position": "ZAG",
      "age": 28,
      "quality": 67
    },
    {
      "number": 23,
      "name": "Tiago Coser",
      "position": "ZAG",
      "age": 22,
      "quality": 72
    },
    {
      "number": 3,
      "name": "Maicon",
      "position": "ZAG",
      "age": 37,
      "quality": 71
    },
    {
      "number": 4,
      "name": "Rodrigo Moledo",
      "position": "ZAG",
      "age": 38,
      "quality": 71
    },
    {
      "number": 21,
      "name": "Thiago Santos",
      "position": "ZAG",
      "age": 36,
      "quality": 71
    },
    {
      "number": 6,
      "name": "Felipe Jonatan",
      "position": "LE",
      "age": 28,
      "quality": 67
    },
    {
      "number": 16,
      "name": "Joao Almeida",
      "position": "LE",
      "age": 20,
      "quality": 73
    },
    {
      "number": 26,
      "name": "Bruno Melo",
      "position": "LE",
      "age": 33,
      "quality": 72
    },
    {
      "number": 44,
      "name": "JP Chermont",
      "position": "LD",
      "age": 20,
      "quality": 68
    },
    {
      "number": 2,
      "name": "Tinga",
      "position": "LD",
      "age": 32,
      "quality": 72
    },
    {
      "number": 36,
      "name": "Vini Paulista",
      "position": "VOL",
      "age": 25,
      "quality": 67
    },
    {
      "number": 8,
      "name": "Wallisson",
      "position": "VOL",
      "age": 28,
      "quality": 73
    },
    {
      "number": 29,
      "name": "Willian Oliveira",
      "position": "VOL",
      "age": 32,
      "quality": 72
    },
    {
      "number": 88,
      "name": "Fernando Sobral",
      "position": "MC",
      "age": 31,
      "quality": 66
    },
    {
      "number": 19,
      "name": "Sebastian Gomez",
      "position": "MC",
      "age": 29,
      "quality": 67
    },
    {
      "number": 39,
      "name": "Gustavo",
      "position": "MEI",
      "age": 23,
      "quality": 73
    },
    {
      "number": 10,
      "name": "Josue",
      "position": "MEI",
      "age": 35,
      "quality": 71
    },
    {
      "number": 7,
      "name": "Joaquin Lavega",
      "position": "PE",
      "age": 21,
      "quality": 67
    },
    {
      "number": 77,
      "name": "Breno Lopes",
      "position": "PE",
      "age": 30,
      "quality": 68
    },
    {
      "number": 32,
      "name": "Pedro Rocha",
      "position": "PE",
      "age": 31,
      "quality": 66
    },
    {
      "number": 20,
      "name": "Keno",
      "position": "PE",
      "age": 36,
      "quality": 71
    },
    {
      "number": 11,
      "name": "Lucas Ronier",
      "position": "PD",
      "age": 21,
      "quality": 67
    },
    {
      "number": 28,
      "name": "Fabinho",
      "position": "PD",
      "age": 26,
      "quality": 67
    },
    {
      "number": 78,
      "name": "Renato Marques",
      "position": "ATA",
      "age": 22,
      "quality": 66
    },
    {
      "number": 99,
      "name": "Rodrigo Rodrigues",
      "position": "ATA",
      "age": 29,
      "quality": 73
    }
  ],
  "mirassol": [
    {
      "number": 22,
      "name": "Walter",
      "position": "GOL",
      "age": 38,
      "quality": 70
    },
    {
      "number": 23,
      "name": "Alex Muralha",
      "position": "GOL",
      "age": 36,
      "quality": 70
    },
    {
      "number": 1,
      "name": "Georgemy",
      "position": "GOL",
      "age": 30,
      "quality": 73
    },
    {
      "number": 90,
      "name": "Thomazella",
      "position": "GOL",
      "age": 35,
      "quality": 62
    },
    {
      "number": 3,
      "name": "Willian Machado",
      "position": "ZAG",
      "age": 29,
      "quality": 66
    },
    {
      "number": 34,
      "name": "Joao Victor",
      "position": "ZAG",
      "age": 28,
      "quality": 66
    },
    {
      "number": 2,
      "name": "Lucas Oliveira",
      "position": "ZAG",
      "age": 30,
      "quality": 66
    },
    {
      "number": 97,
      "name": "Rodrigues",
      "position": "ZAG",
      "age": 28,
      "quality": 72
    },
    {
      "number": 6,
      "name": "Reinaldo",
      "position": "LE",
      "age": 36,
      "quality": 70
    },
    {
      "number": 12,
      "name": "Victor Luis",
      "position": "LE",
      "age": 32,
      "quality": 71
    },
    {
      "number": 14,
      "name": "Igor Carius",
      "position": "LE",
      "age": 33,
      "quality": 71
    },
    {
      "number": 32,
      "name": "Igor Formiga",
      "position": "LD",
      "age": 27,
      "quality": 66
    },
    {
      "number": 20,
      "name": "Daniel Borges",
      "position": "LD",
      "age": 33,
      "quality": 71
    },
    {
      "number": 25,
      "name": "Neto Moura",
      "position": "VOL",
      "age": 29,
      "quality": 66
    },
    {
      "number": 5,
      "name": "Yuri Lara",
      "position": "VOL",
      "age": 32,
      "quality": 71
    },
    {
      "number": 18,
      "name": "Gabriel Pires",
      "position": "VOL",
      "age": 32,
      "quality": 63
    },
    {
      "number": 8,
      "name": "Denilson",
      "position": "MC",
      "age": 25,
      "quality": 66
    },
    {
      "number": 21,
      "name": "Jose Aldo",
      "position": "MC",
      "age": 27,
      "quality": 66
    },
    {
      "number": 7,
      "name": "Shaylon",
      "position": "MEI",
      "age": 29,
      "quality": 66
    },
    {
      "number": 33,
      "name": "Eduardo",
      "position": "MEI",
      "age": 36,
      "quality": 70
    },
    {
      "number": 26,
      "name": "Lucas Mugni",
      "position": "MEI",
      "age": 34,
      "quality": 70
    },
    {
      "number": 10,
      "name": "Chico Kim",
      "position": "MEI",
      "age": 34,
      "quality": 70
    },
    {
      "number": 77,
      "name": "Alesson",
      "position": "PE",
      "age": 27,
      "quality": 66
    },
    {
      "number": 27,
      "name": "Antonio Galeano",
      "position": "PD",
      "age": 26,
      "quality": 67
    },
    {
      "number": 11,
      "name": "Negueba",
      "position": "PD",
      "age": 26,
      "quality": 67
    },
    {
      "number": 17,
      "name": "Everton Galdino",
      "position": "PD",
      "age": 29,
      "quality": 66
    },
    {
      "number": 96,
      "name": "Carlos Eduardo",
      "position": "PD",
      "age": 29,
      "quality": 72
    },
    {
      "number": 117,
      "name": "Luiz Filipe",
      "position": "PD",
      "age": 24,
      "quality": 72
    },
    {
      "number": 95,
      "name": "Edson Carioca",
      "position": "ATA",
      "age": 28,
      "quality": 66
    },
    {
      "number": 99,
      "name": "Andre Luis",
      "position": "ATA",
      "age": 32,
      "quality": 65
    },
    {
      "number": 9,
      "name": "Nathan Fogaca",
      "position": "ATA",
      "age": 26,
      "quality": 66
    },
    {
      "number": 29,
      "name": "Tiquinho Soares",
      "position": "ATA",
      "age": 35,
      "quality": 70
    }
  ],
  "remo": [
    {
      "number": 97,
      "name": "Ivan",
      "position": "GOL",
      "age": 28,
      "quality": 63
    },
    {
      "number": 88,
      "name": "Marcelo Rangel",
      "position": "GOL",
      "age": 37,
      "quality": 67
    },
    {
      "number": 94,
      "name": "Ygor Vinhas",
      "position": "GOL",
      "age": 32,
      "quality": 69
    },
    {
      "number": 18,
      "name": "Tchamba",
      "position": "ZAG",
      "age": 27,
      "quality": 69
    },
    {
      "number": 27,
      "name": "Kayky Almeida",
      "position": "ZAG",
      "age": 21,
      "quality": 68
    },
    {
      "number": 3,
      "name": "Thalisson",
      "position": "ZAG",
      "age": 24,
      "quality": 69
    },
    {
      "number": 13,
      "name": "Marllon",
      "position": "ZAG",
      "age": 34,
      "quality": 67
    },
    {
      "number": 17,
      "name": "Cristian Tassano",
      "position": "ZAG",
      "age": 29,
      "quality": 69
    },
    {
      "number": 5,
      "name": "Leo Andrade",
      "position": "ZAG",
      "age": 28,
      "quality": 69
    },
    {
      "number": 24,
      "name": "Braian Cufre",
      "position": "LE",
      "age": 29,
      "quality": 63
    },
    {
      "number": 98,
      "name": "Mayk",
      "position": "LE",
      "age": 26,
      "quality": 69
    },
    {
      "number": 101,
      "name": "Joao Lucas",
      "position": "LD",
      "age": 28,
      "quality": 63
    },
    {
      "number": 2,
      "name": "Matheus Alexandre",
      "position": "LD",
      "age": 27,
      "quality": 63
    },
    {
      "number": 79,
      "name": "Marcelinho",
      "position": "LD",
      "age": 27,
      "quality": 69
    },
    {
      "number": 12,
      "name": "Patrick de Paula",
      "position": "VOL",
      "age": 26,
      "quality": 64
    },
    {
      "number": 14,
      "name": "Leonel Picco",
      "position": "VOL",
      "age": 27,
      "quality": 64
    },
    {
      "number": 28,
      "name": "Ze Welison",
      "position": "VOL",
      "age": 31,
      "quality": 62
    },
    {
      "number": 26,
      "name": "David Braga",
      "position": "VOL",
      "age": 24,
      "quality": 69
    },
    {
      "number": 77,
      "name": "Panagiotis Tachtsidis",
      "position": "VOL",
      "age": 35,
      "quality": 67
    },
    {
      "number": 55,
      "name": "Ze Ricardo",
      "position": "VOL",
      "age": 27,
      "quality": 69
    },
    {
      "number": 35,
      "name": "Freitas",
      "position": "VOL",
      "age": 23,
      "quality": 69
    },
    {
      "number": 8,
      "name": "Patrick",
      "position": "MC",
      "age": 33,
      "quality": 68
    },
    {
      "number": 7,
      "name": "Giovanni Pavani",
      "position": "MC",
      "age": 29,
      "quality": 69
    },
    {
      "number": 23,
      "name": "Franco Catarozzi",
      "position": "MC",
      "age": 26,
      "quality": 69
    },
    {
      "number": 15,
      "name": "Vitor Bueno",
      "position": "MEI",
      "age": 31,
      "quality": 62
    },
    {
      "number": 33,
      "name": "Diego Hernandez",
      "position": "PE",
      "age": 25,
      "quality": 63
    },
    {
      "number": 11,
      "name": "Alef Manga",
      "position": "PE",
      "age": 31,
      "quality": 68
    },
    {
      "number": 37,
      "name": "Jaja",
      "position": "PE",
      "age": 27,
      "quality": 69
    },
    {
      "number": 10,
      "name": "Jaderson",
      "position": "PE",
      "age": 25,
      "quality": 69
    },
    {
      "number": 22,
      "name": "Yago Pikachu",
      "position": "PD",
      "age": 33,
      "quality": 68
    },
    {
      "number": 19,
      "name": "Gabriel Taliari",
      "position": "ATA",
      "age": 29,
      "quality": 63
    },
    {
      "number": 9,
      "name": "Carlinhos",
      "position": "ATA",
      "age": 29,
      "quality": 63
    },
    {
      "number": 45,
      "name": "Joao Pedro",
      "position": "ATA",
      "age": 29,
      "quality": 69
    },
    {
      "number": 71,
      "name": "Rafael Monti",
      "position": "ATA",
      "age": 26,
      "quality": 69
    },
    {
      "number": 99,
      "name": "Gabriel Poveda",
      "position": "ATA",
      "age": 27,
      "quality": 69
    },
    {
      "number": 39,
      "name": "Eduardo Melo",
      "position": "ATA",
      "age": 24,
      "quality": 69
    }
  ],
  "chapecoense": [
    {
      "number": 98,
      "name": "Anderson",
      "position": "GOL",
      "age": 28,
      "quality": 71
    },
    {
      "number": 1,
      "name": "Rafael Santos",
      "position": "GOL",
      "age": 37,
      "quality": 68
    },
    {
      "number": 92,
      "name": "Matheus Aurelio",
      "position": "GOL",
      "age": 26,
      "quality": 63
    },
    {
      "number": 3,
      "name": "Doma",
      "position": "ZAG",
      "age": 27,
      "quality": 70
    },
    {
      "number": 4,
      "name": "Joao Paulo",
      "position": "ZAG",
      "age": 28,
      "quality": 70
    },
    {
      "number": 25,
      "name": "Victor Caetano",
      "position": "ZAG",
      "age": 28,
      "quality": 70
    },
    {
      "number": 33,
      "name": "Bruno Leonardo",
      "position": "ZAG",
      "age": 29,
      "quality": 70
    },
    {
      "number": 15,
      "name": "Rafael Thyere",
      "position": "ZAG",
      "age": 32,
      "quality": 69
    },
    {
      "number": 21,
      "name": "Kauan Faria",
      "position": "ZAG",
      "age": 23,
      "quality": 62
    },
    {
      "number": 35,
      "name": "Vinicius Eduardo",
      "position": "ZAG",
      "age": 21,
      "quality": 61
    },
    {
      "number": 6,
      "name": "Mancha",
      "position": "LE",
      "age": 25,
      "quality": 70
    },
    {
      "number": 37,
      "name": "Walter Clar",
      "position": "LE",
      "age": 31,
      "quality": 69
    },
    {
      "number": 91,
      "name": "Bruno Pacheco",
      "position": "LE",
      "age": 34,
      "quality": 68
    },
    {
      "number": 103,
      "name": "Da Silva",
      "position": "LE",
      "age": 26,
      "quality": 62
    },
    {
      "number": 2,
      "name": "Marcos Vinicius",
      "position": "LD",
      "age": 29,
      "quality": 70
    },
    {
      "number": 26,
      "name": "Everton",
      "position": "LD",
      "age": 31,
      "quality": 69
    },
    {
      "number": 23,
      "name": "Gustavo Talles",
      "position": "LD",
      "age": 22,
      "quality": 61
    },
    {
      "number": 99,
      "name": "Carvalheira",
      "position": "VOL",
      "age": 26,
      "quality": 64
    },
    {
      "number": 27,
      "name": "Camilo",
      "position": "VOL",
      "age": 27,
      "quality": 64
    },
    {
      "number": 22,
      "name": "Higor Meritao",
      "position": "VOL",
      "age": 31,
      "quality": 69
    },
    {
      "number": 17,
      "name": "Vinicius Balieiro",
      "position": "VOL",
      "age": 26,
      "quality": 70
    },
    {
      "number": 16,
      "name": "Bruno Matias",
      "position": "MC",
      "age": 27,
      "quality": 70
    },
    {
      "number": 5,
      "name": "Joao Vitor",
      "position": "MC",
      "age": 28,
      "quality": 70
    },
    {
      "number": 19,
      "name": "David Antunes",
      "position": "MC",
      "age": 20,
      "quality": 70
    },
    {
      "number": 8,
      "name": "Robert Santos",
      "position": "MEI",
      "age": 22,
      "quality": 63
    },
    {
      "number": 20,
      "name": "Jean Carlos",
      "position": "MEI",
      "age": 34,
      "quality": 68
    },
    {
      "number": 10,
      "name": "Giovanni Augusto",
      "position": "MEI",
      "age": 36,
      "quality": 68
    },
    {
      "number": 38,
      "name": "Wermeson",
      "position": "MEI",
      "age": 25,
      "quality": 62
    },
    {
      "number": 31,
      "name": "Mauricio Garcez",
      "position": "PE",
      "age": 29,
      "quality": 64
    },
    {
      "number": 77,
      "name": "Italo Vargas",
      "position": "PE",
      "age": 23,
      "quality": 64
    },
    {
      "number": 97,
      "name": "Enio",
      "position": "PE",
      "age": 25,
      "quality": 70
    },
    {
      "number": 94,
      "name": "Kevin Ramirez",
      "position": "PE",
      "age": 32,
      "quality": 69
    },
    {
      "number": 7,
      "name": "Marcinho",
      "position": "PD",
      "age": 30,
      "quality": 70
    },
    {
      "number": 70,
      "name": "Rubens",
      "position": "PD",
      "age": 23,
      "quality": 70
    },
    {
      "number": 18,
      "name": "Neto Pessoa",
      "position": "ATA",
      "age": 31,
      "quality": 69
    },
    {
      "number": 11,
      "name": "Yannick Bolasie",
      "position": "ATA",
      "age": 36,
      "quality": 68
    },
    {
      "number": 40,
      "name": "Joao Bom",
      "position": "ATA",
      "age": 20,
      "quality": 62
    }
  ]
};

Object.assign(referenceSquads, generatedSerieAReferenceSquads);

const realNamesByPosition = {
  GOL: ["Weverton", "Agustin Rossi", "Cassio", "Everson", "Joao Ricardo", "Lucas Perri", "Bento", "Fabio", "Leo Jardim", "Gabriel Brazao"],
  ZAG: ["Gustavo Gomez", "Murilo", "Leo Ortiz", "Leo Pereira", "Thiago Silva", "Gil", "Jemerson", "Kannemann", "Fabricio Bruno", "Nino"],
  LD: ["Marcos Rocha", "Fagner", "Samuel Xavier", "Mayke", "Varela", "William", "Joao Pedro", "JP Chermont", "Santiago Arias", "Paulo Henrique"],
  LE: ["Piquerez", "Alex Sandro", "Ayrton Lucas", "Marlon", "Marcelo", "Reinaldo", "Lucas Piton", "Guilherme Arana", "Escobar", "Cuiabano"],
  VOL: ["Anibal Moreno", "Erick Pulgar", "Allan", "Lucas Romero", "Raniele", "Andre", "Marlon Freitas", "Gregore", "Joao Schmidt", "Diego Pituca"],
  MC: ["Gerson", "Matheus Henrique", "Maycon", "Richard Rios", "Martinelli", "Villasanti", "Hugo Moura", "Jean Lucas", "Pepe", "Edenilson"],
  MEI: ["Raphael Veiga", "Arrascaeta", "Matheus Pereira", "Rodrigo Garro", "Ganso", "Philippe Coutinho", "Payet", "Cauly", "Cristaldo", "Oscar"],
  PD: ["Felipe Anderson", "Luiz Araujo", "Gabriel Veron", "Angel Romero", "Jhon Arias", "Adson", "Soteldo", "Otero", "Rayan", "Pavon"],
  PE: ["Dudu", "Bruno Henrique", "Everton Cebolinha", "Keno", "Talles Magno", "Guilherme", "Biel", "Michael", "Savarino", "Keno"],
  ATA: ["Pedro", "Gabigol", "Flaco Lopez", "Rony", "Kaio Jorge", "Yuri Alberto", "German Cano", "Calleri", "Vegetti", "Tiquinho Soares"]
};

const knownPlayerPositions = new Map();
for (const [teamId, names] of Object.entries(realNamesByTeam)) {
  const positions = realPositionsByTeam[teamId] || [];
  names.forEach((name, index) => {
    if (positions[index]) {
      knownPlayerPositions.set(playerNameKey(name), positions[index]);
    }
  });
}
for (const squad of Object.values(referenceSquads)) {
  for (const player of squad) {
    knownPlayerPositions.set(playerNameKey(player.name), player.position);
  }
}
for (const [position, names] of Object.entries(realNamesByPosition)) {
  names.forEach((name) => {
    if (!knownPlayerPositions.has(playerNameKey(name))) {
      knownPlayerPositions.set(playerNameKey(name), position);
    }
  });
}

const serieDLabelIdOverrides = {
  "Humaita-AC": "humaita",
  "Aparecidense-GO": "aparecidense",
  "Capital-DF": "capital",
  "Ceilandia-DF": "ceilandia",
  "Aguia de Maraba-PA": "aguia-maraba",
  "Moto Club-MA": "moto-club",
  "Atletico-CE": "atletico-ce",
  "Altos-PI": "altos",
  "ABC-RN": "abc",
  "America-RN": "america-rn",
  "Central-PE": "central",
  "Retro-PE": "retro",
  "Sergipe-SE": "sergipe",
  "ASA-AL": "asa",
  "CSA-AL": "csa",
  "CSE-AL": "cse",
  "CRAC-GO": "crac",
  "Portuguesa-RJ": "portuguesa-rj",
  "America-RJ": "america-rj",
  "Agua Santa-SP": "agua-santa",
  "Cianorte-PR": "cianorte",
  "Marcilio Dias-SC": "marcilio-dias",
  "Brasil-RS": "brasil-pelotas"
};

const serieDTeams2026 = buildSerieDTeamTemplates();
const serieDOfficialIds = new Set(serieDTeams2026.map((team) => team.id));
const serieDGroupTeamIds2026 = serieDGroupLabels2026.map((group) => ({
  id: group.id,
  name: group.name,
  teamIds: group.teams.map((label) => serieDLabelIdOverrides[label] || slugifyId(label))
}));
const stateSupplementalTeamLabels = {
  AC: ["Rio Branco-AC", "Vasco-AC", "ADESG-AC", "Sao Francisco-AC", "Placido de Castro-AC", "Andira-AC", "Atletico Acreano-AC", "Nauas-AC", "Santa Cruz-AC"],
  AL: ["Murici-AL", "Coruripe-AL", "Penedense-AL", "CEO-AL", "Zumbi-AL", "Miguelense-AL", "Dimensao Saude-AL", "FF Sport-AL", "Cruzeiro-AL", "Jacioba-AL", "Guarany Alagoano-AL"],
  AM: ["Princesa do Solimoes-AM", "Iranduba-AM", "Parintins-AM", "Rio Negro-AM", "Sao Raimundo-AM", "Fast Clube-AM", "Operario-AM", "Sete-AM", "Cliper-AM", "Taruma-AM"],
  AP: ["Ypiranga-AP", "Santos-AP", "Independente-AP", "Sao Paulo-AP", "Macapa-AP", "Santana-AP", "Mazagao-AP"],
  BA: ["Barcelona de Ilheus-BA", "Jequie-BA", "Bahia de Feira-BA", "Itabuna-BA", "Colo-Colo-BA", "Vitoria da Conquista-BA", "Fluminense de Feira-BA", "Galicia-BA", "Grapiuna-BA", "Feirense-BA"],
  CE: ["Pacajus-CE", "Horizonte-CE", "Guarany de Sobral-CE", "Caucaia-CE", "Icasa-CE", "Barbalha-CE", "Floresta-CE", "Ferroviario-CE", "Uniclinic-CE"],
  DF: ["Real Brasilia-DF", "Sobradinho-DF", "Paranoa-DF", "Samambaia-DF", "Santa Maria-DF", "Legiao-DF", "Luziania-DF", "Planaltina-DF"],
  ES: ["Desportiva Ferroviaria-ES", "Porto Vitoria-ES", "Serra-ES", "Nova Venecia-ES", "Linhares-ES", "Vilavelhense-ES", "Capixaba-ES", "Rio Branco VN-ES", "Estrela do Norte-ES"],
  GO: ["Anapolis-GO", "Goianesia-GO", "Ipora-GO", "Jataiense-GO", "Morrinhos-GO", "Trindade-GO", "Gremio Anapolis-GO", "Itumbiara-GO", "Aparecida-GO", "Cerrado-GO"],
  MA: ["Tuntum-MA", "Pinheiro-MA", "Cordino-MA", "Sao Jose-MA", "Bacabal-MA", "Chapadinha-MA", "Santa Quiteria-MA", "Timon-MA", "Expressinho-MA"],
  MG: ["Villa Nova-MG", "URT-MG", "Democrata SL-MG", "Itabirito-MG", "Boa Esporte-MG", "Tupynambas-MG", "Aymores-MG", "Caldense-MG", "Ipatinga-MG", "North-MG"],
  MS: ["Costa Rica-MS", "Aquidauanense-MS", "Dourados-MS", "Comercial-MS", "Portuguesa-MS", "Coxim-MS", "Naviraiense-MS", "Corumbaense-MS", "Novo-MS", "Aguia Negra-MS"],
  MT: ["Dom Bosco-MT", "Academia-MT", "Cacerense-MT", "Sinop-MT", "Araguaia-MT", "Sport Sinop-MT", "Cuiaba Arsenal-MT", "Campo Novo-MT"],
  PA: ["Cameta-PA", "Bragantino-PA", "Castanhal-PA", "Sao Francisco-PA", "Tapajos-PA", "Independente-PA", "Itupiranga-PA", "Paragominas-PA", "Santa Rosa-PA", "Caete-PA"],
  PB: ["Botafogo-PB", "Nacional de Patos-PB", "CSP-PB", "Pombal-PB", "Auto Esporte-PB", "Queimadense-PB", "Sabugy-PB", "Picuiense-PB", "Esporte de Patos-PB"],
  PE: ["Salgueiro-PE", "Petrolina-PE", "Afogados-PE", "Vera Cruz-PE", "Ibis-PE", "Porto-PE", "Belo Jardim-PE", "Ypiranga-PE", "Jaguar-PE"],
  PI: ["River-PI", "Oeirense-PI", "4 de Julho-PI", "Corisabba-PI", "Comercial-PI", "Tiradentes-PI", "Flamengo-PI", "Caicara-PI"],
  PR: ["Londrina-PR", "Maringa-PR", "Operario-PR", "Parana Clube-PR", "Rio Branco-PR", "Foz do Iguacu-PR", "Patriotas-PR", "Andraus-PR", "PSTC-PR"],
  RJ: ["Bangu-RJ", "Boavista-RJ", "Volta Redonda-RJ", "Resende-RJ", "Olaria-RJ", "Americano-RJ", "Cabofriense-RJ", "Friburguense-RJ", "Duque de Caxias-RJ"],
  RN: ["Globo-RN", "Potiguar Mossoro-RN", "Forca e Luz-RN", "Alecrim-RN", "Baraunas-RN", "Santa Cruz-RN", "ASSU-RN", "Mossoro-RN", "Parnamirim-RN"],
  RO: ["Ji-Parana-RO", "Barcelona-RO", "Uniao Cacoalense-RO", "Vilhena-RO", "Genus-RO", "Rondoniense-RO", "Real Ariquemes-RO", "Rolim de Moura-RO"],
  RR: ["Nautico-RR", "Rio Negro-RR", "Real-RR", "Progresso-RR", "Atletico Roraima-RR", "Bare-RR", "River-RR"],
  RS: ["Novo Hamburgo-RS", "Avenida-RS", "Pelotas-RS", "Lajeadense-RS", "Veranopolis-RS", "Esportivo-RS", "Aimore-RS", "Monsoon-RS", "Inter SM-RS", "Passo Fundo-RS"],
  SC: ["Concordia-SC", "Hercilio Luz-SC", "Camboriu-SC", "Nacao-SC", "Juventus-SC", "Metropolitano-SC", "Avai-SC", "Prospera-SC", "Caravaggio-SC"],
  SE: ["Falcon-SE", "Dorense-SE", "America-SE", "Boca Junior-SE", "Olimpico-SE", "Frei Paulistano-SE", "Guarany-SE", "Estanciano-SE"],
  SP: ["Ferroviaria-SP", "Inter de Limeira-SP", "Ituano-SP", "Guarani-SP", "Botafogo-SP", "Ponte Preta-SP", "Sao Bernardo-SP", "Novorizontino-SP", "Oeste-SP", "Sao Bento-SP", "Juventus-SP", "Taubate-SP", "Linense-SP", "Santo Andre-SP", "Portuguesa Santista-SP"],
  TO: ["Capital-TO", "Uniao-TO", "Gurupi-TO", "Palmas-TO", "Interporto-TO", "Bela Vista-TO", "Tocantins-TO", "Sparta-TO", "Paraiso-TO", "Colinas-TO"]
};
const stateSupplementalReserveTeamLabels = {
  AL: ["Santa Rita-AL", "Dinamico-AL", "Desportivo Alianca-AL", "Comercial-AL"],
  AM: ["Unidos do Alvorada-AM", "Sul America-AM", "Penarol-AM", "Holanda-AM"],
  AP: ["Cristal-AP", "Alianca-AP", "Laranjal-AP", "EC Macapa-AP"],
  BA: ["Jacobina-BA", "Doce Mel-BA", "UNIRB-BA", "Catuense-BA", "Leoncico-BA"],
  CE: ["Tiradentes-CE", "Crato-CE", "Itapipoca-CE", "Guarani de Juazeiro-CE", "Quixada-CE", "Limoeiro-CE", "Maranguape-CE", "Pacatuba-CE"],
  DF: ["Botafogo-DF", "Brasilia-DF", "Ceilandense-DF", "Unai-DF", "Formosa-DF", "Bosque Formosa-DF", "Greval-DF", "Sesp Samambaense-DF"],
  ES: ["Castelo-ES", "GEL-ES", "Sport-ES", "Sao Mateus-ES", "Tupy-ES", "Aster-ES", "Pinheiros-ES", "Linhares FC-ES"],
  GO: ["Rio Verde-GO", "Santa Helena-GO", "Mineiros-GO", "Jaragua-GO", "Anapolina-GO", "Aparecida-GO", "Novo Horizonte-GO"],
  MA: ["Viana-MA", "Americano-MA", "Tupan-MA", "ITZ Sport-MA", "Timon-MA", "Expressinho-MA"],
  MG: ["Mamore-MG", "Nacional de Muriae-MG", "Valeriodoce-MG", "Guarani-MG", "Coimbra-MG", "Uniao Luziense-MG", "Contagem-MG", "Boston City-MG"],
  MS: ["Maracaju-MS", "Serc-MS", "Sete de Setembro-MS", "Tres Lagoas-MS", "Uniao ABC-MS", "Douradina-MS", "Pantanal-MS", "Aquidauana-MS"],
  MT: ["Pocone-MT", "Sorriso-MT", "Rondonopolis-MT", "Juara-MT", "Paulistano-MT", "Santa Cruz-MT"],
  PA: ["Sport Belem-PA", "Vila Rica-PA", "Pedreira-PA", "Gaviao Kyikateje-PA", "Parauapebas-PA", "Tiradentes-PA", "Venus-PA", "Santa Maria-PA", "Carajas-PA", "Sao Raimundo-PA", "Vitoria do Xingu-PA", "Izabelense-PA", "Pinheirense-PA", "Tesla-PA"],
  PB: ["Atletico Cajazeirense-PB", "Perilima-PB", "Sport Lagoa Seca-PB", "Serrano-PB", "Miramar-PB", "Femar-PB", "Sao Paulo Crystal-PB", "Desportiva Guarabira-PB", "Confianca de Sape-PB"],
  PE: ["Santa Cruz-PE", "Sete de Setembro-PE", "Centro Limoeirense-PE", "Vitoria-PE", "Araripina-PE", "Cabense-PE", "Ferroviario do Cabo-PE", "Flamengo Arcoverde-PE", "Cha Grande-PE"],
  PI: ["Picos-PI", "Pedro II-PI", "Timom-PI", "Ferroviario-PI", "Princesa do Sul-PI", "Fluminense Sub-20-PI", "Barras-PI"],
  PR: ["Aruko-PR", "Nacional-PR", "Toledo-PR", "Uniao Beltrao-PR", "Paranavai-PR", "Iraty-PR", "Apucarana-PR", "Prudentopolis-PR", "Rolandia-PR", "Gremio Maringa-PR", "Vere-PR"],
  RJ: ["Macae-RJ", "Audax Rio-RJ", "Artsul-RJ", "Serrano-RJ", "Goytacaz-RJ", "Sao Goncalo-RJ", "Barra Mansa-RJ", "Angra dos Reis-RJ"],
  RN: ["Palmeira-RN", "Visao Celeste-RN", "Riachuelo-RN", "QFC-RN", "Parnamirim SC-RN", "Alecrim Potiguar-RN"],
  RO: ["Pimentense-RO", "Cacoalense-RO", "Ariquemes-RO", "Guajara-RO"],
  RR: ["Sampaio-RR", "Roraima-RR", "Sao Luiz-RR"],
  RS: ["Sao Paulo-RS", "Gloria-RS", "Guarani-VA-RS", "Santa Cruz-RS", "Sao Gabriel-RS", "Cruzeiro-RS", "Bage-RS", "Internacional-SM-RS", "Brasil-Farroupilha-RS", "Gramadense-RS", "Uniao Frederiquense-RS", "Tupi-RS", "Igrejinha-RS", "Sapucaiense-RS"],
  SC: ["Carlos Renaux-SC", "Tubarao-SC", "Guarani de Palhoca-SC", "Internacional de Lages-SC", "Atletico Catarinense-SC", "Imbituba-SC"],
  SE: ["Maruinense-SE", "Socorrense-SE", "Sete de Junho-SE", "Caninde-SE", "Rosario Central-SE", "Coritiba-SE", "Amadense-SE", "Botafogo-SE", "Riachao-SE", "Independente-SE"],
  SP: ["Comercial-SP", "Rio Claro-SP", "Primavera-SP", "Monte Azul-SP", "Capivariano-SP", "Lemense-SP", "Barretos-SP", "Rio Preto-SP", "Paulista-SP"],
  TO: ["Uniao Araguainense-TO", "Araguacema-TO", "Batalhao-TO", "Kabure-TO", "Tocantins EC-TO", "Arsenal-TO", "Alvorada-TO"]
};
const stateSupplementalTeams = buildStateSupplementalTeamTemplates();

const teamTemplates = mergeTeamTemplates([
  ...baseTeams,
  ...extraTeams.filter((team) => (team.division || "A") !== "D" || serieDOfficialIds.has(team.id)),
  ...serieDTeams2026,
  ...stateSupplementalTeams
]);
applyRelativeStrengthDefaults(teamTemplates);
const teamTemplateById = new Map(teamTemplates.map((team) => [team.id, team]));
const teams = teamTemplates.map((team, index) => ({
  ...team,
  country: team.country || "Brasil",
  uf: inferTeamUf(team),
  division: team.division || "A",
  financialPower: Number(team.budget || 1),
  budget: STARTING_CASH_MILLIONS,
  ticketPrice: defaultTicketPrice(team),
  squad: makeSquad(team, index)
}));

const teamById = new Map(teams.map((team) => [team.id, team]));

function buildSerieDTeamTemplates() {
  return serieDGroupLabels2026.flatMap((group, groupIndex) => group.teams.map((label, teamIndex) => {
    const parsed = parseSerieDLabel(label);
    const stateDefaults = serieDDefaultsForUf(parsed.uf);
    const basePower = 53 + Math.max(0, 8 - groupIndex % 8) * 0.35 + (teamIndex % 3);
    return {
      id: serieDLabelIdOverrides[label] || slugifyId(label),
      name: parsed.name,
      shortName: parsed.shortName,
      badgeText: parsed.badgeText,
      uf: parsed.uf,
      city: stateDefaults.city,
      stadium: stateDefaults.stadium,
      capacity: stateDefaults.capacity + (teamIndex % 4) * 1500,
      colors: stateDefaults.colors,
      attack: Math.round(basePower),
      midfield: Math.round(basePower),
      defense: Math.round(basePower),
      morale: Math.round(basePower + 4),
      budget: Number((0.55 + (teamIndex % 4) * 0.12).toFixed(2)),
      division: "D",
      serieDGroupId: group.id,
      serieDGroupName: group.name,
      serieDOrder: groupIndex * 10 + teamIndex
    };
  }));
}

function buildStateSupplementalTeamTemplates() {
  const existingIds = new Set([...baseTeams, ...extraTeams, ...serieDTeams2026].map((team) => team.id));
  const supplemental = [];
  const labelsByUf = {};
  for (const [uf, labels] of Object.entries(stateSupplementalTeamLabels)) {
    labelsByUf[uf] = [...labels];
  }
  for (const [uf, labels] of Object.entries(stateSupplementalReserveTeamLabels)) {
    labelsByUf[uf] = [...(labelsByUf[uf] || []), ...labels];
  }
  for (const [uf, labels] of Object.entries(labelsByUf)) {
    const defaults = serieDDefaultsForUf(uf);
    labels.forEach((label, index) => {
      const parsed = parseSerieDLabel(label);
      const baseId = slugifyId(label);
      const plainId = slugifyId(parsed.name);
      if (existingIds.has(baseId) || existingIds.has(plainId)) {
        return;
      }
      const id = existingIds.has(plainId) ? baseId : plainId;
      existingIds.add(id);
      const strength = index < 4 ? 2 : 1;
      const basePower = internalPowerFromEditorStrength(strength);
      supplemental.push({
        id,
        name: parsed.name,
        shortName: parsed.shortName,
        badgeText: parsed.badgeText,
        uf,
        city: defaults.city,
        stadium: defaults.stadium,
        capacity: Math.max(1500, Number(defaults.capacity || 10000) - 4500 + (index % 5) * 650),
        colors: defaults.colors,
        attack: basePower,
        midfield: basePower,
        defense: basePower,
        morale: 45 + (index % 5),
        budget: 0.2,
        strength,
        targetStrength: strength,
        division: "D",
        stateOnly: true
      });
    });
  }
  return supplemental;
}

function parseSerieDLabel(label) {
  const match = String(label || "").match(/^(.*)-([A-Z]{2})$/);
  const name = match ? match[1] : String(label || "Clube");
  const uf = match ? match[2] : "";
  const words = name.split(/\s+/).filter(Boolean);
  const badgeText = words.length === 1
    ? words[0].slice(0, 3).toUpperCase()
    : words.slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  return {
    name,
    shortName: name,
    badgeText,
    uf
  };
}

function slugifyId(value) {
  return String(value || "clube")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function mergeTeamTemplates(list) {
  const map = new Map();
  for (const team of list) {
    if (!team?.id) {
      continue;
    }
    const existing = map.get(team.id);
    if (!existing) {
      map.set(team.id, { ...team });
      continue;
    }
    map.set(team.id, {
      ...team,
      ...existing,
      division: team.division || existing.division,
      serieDGroupId: team.serieDGroupId || existing.serieDGroupId,
      serieDGroupName: team.serieDGroupName || existing.serieDGroupName,
      serieDOrder: Number.isFinite(Number(team.serieDOrder)) ? team.serieDOrder : existing.serieDOrder
    });
  }
  return [...map.values()];
}

function applyRelativeStrengthDefaults(list) {
  const ranges = {
    A: [16, 23],
    B: [10, 15],
    C: [6, 9],
    D: [2, 5]
  };
  const byDivision = new Map();
  for (const team of list) {
    const division = String(team.division || "A").toUpperCase();
    if (!byDivision.has(division)) {
      byDivision.set(division, []);
    }
    byDivision.get(division).push(team);
    team.country = team.country || "Brasil";
  }
  for (const [division, divisionTeams] of byDivision.entries()) {
    const [min, max] = ranges[division] || [10, 16];
    const ranked = [...divisionTeams].sort((a, b) => {
      const powerDiff = templatePower(b) - templatePower(a);
      if (powerDiff !== 0) {
        return powerDiff;
      }
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
    ranked.forEach((team, index) => {
      const ratio = ranked.length <= 1 ? 0 : index / (ranked.length - 1);
      const strength = clamp(Math.round(max - (max - min) * ratio), 1, 30);
      applyEditorStrengthToTeam(team, strength);
    });
  }
  recalculateBrazilDivisionsByStrength(list);
}

function templatePower(team) {
  return (
    Number(team.attack || 60) * 0.34
    + Number(team.midfield || 60) * 0.33
    + Number(team.defense || 60) * 0.33
    + Number(team.budget || 1) * 0.8
  );
}

const playerQualityRangeAnchors = [
  { strength: 0, min: 0, max: 6 },
  { strength: 2, min: 5, max: 18 },
  { strength: 5, min: 18, max: 28 },
  { strength: 6, min: 22, max: 34 },
  { strength: 9, min: 32, max: 42 },
  { strength: 10, min: 36, max: 48 },
  { strength: 15, min: 50, max: 60 },
  { strength: 16, min: 54, max: 64 },
  { strength: 20, min: 62, max: 72 },
  { strength: 23, min: 68, max: 78 },
  { strength: 28, min: 78, max: 86 },
  { strength: 30, min: 82, max: 89 }
];

const teamStrengthScoreAnchors = [
  { strength: 0, score: 0 },
  { strength: 2, score: 14.5 },
  { strength: 5, score: 23 },
  { strength: 6, score: 28 },
  { strength: 9, score: 37 },
  { strength: 10, score: 42 },
  { strength: 15, score: 55 },
  { strength: 16, score: 58.5 },
  { strength: 20, score: 66.5 },
  { strength: 23, score: 74 },
  { strength: 28, score: 83 },
  { strength: 30, score: 86 }
];

function configuredStrengthFromTeam(team) {
  if (Number.isFinite(Number(team?.targetStrength))) {
    return clamp(Math.round(Number(team.targetStrength)), 0, 30);
  }
  if (Number.isFinite(Number(team?.strength))) {
    return clamp(Math.round(Number(team.strength)), 0, 30);
  }
  const average = (Number(team?.attack || 60) + Number(team?.midfield || 60) + Number(team?.defense || 60)) / 3;
  return clamp(Math.round((average - 46) / 1.45), 0, 30);
}

function editorStrengthFromTeam(team) {
  if (Array.isArray(team?.squad) && team.squad.length >= 11) {
    return calculateTeamStrengthFromSquad(team);
  }
  return configuredStrengthFromTeam(team);
}

function internalPowerFromEditorStrength(strength) {
  return clamp(Math.round(43 + clamp(Math.round(Number(strength || 12)), 0, 30) * 1.65), 38, 90);
}

function interpolateByStrength(strength, field) {
  const normalized = clampNumber(Number(strength || 0), 0, 30);
  for (let index = 0; index < playerQualityRangeAnchors.length - 1; index += 1) {
    const current = playerQualityRangeAnchors[index];
    const next = playerQualityRangeAnchors[index + 1];
    if (normalized >= current.strength && normalized <= next.strength) {
      const ratio = (normalized - current.strength) / Math.max(1, next.strength - current.strength);
      return current[field] + (next[field] - current[field]) * ratio;
    }
  }
  return playerQualityRangeAnchors[playerQualityRangeAnchors.length - 1][field];
}

function playerQualityRangeFromStrength(strength) {
  return {
    min: clamp(Math.round(interpolateByStrength(strength, "min")), 0, 89),
    max: clamp(Math.round(interpolateByStrength(strength, "max")), 0, 89)
  };
}

function applyEditorStrengthToTeam(team, strength) {
  const normalized = clamp(Math.round(Number(strength ?? configuredStrengthFromTeam(team))), 0, 30);
  const previousAverage = (Number(team.attack || 60) + Number(team.midfield || 60) + Number(team.defense || 60)) / 3 || 60;
  const base = internalPowerFromEditorStrength(normalized);
  const offset = (value) => clamp(Math.round(base + clamp(Math.round(Number(value || previousAverage) - previousAverage), -2, 2)), 45, 90);
  team.strength = normalized;
  team.targetStrength = normalized;
  team.coachQuality = clamp(Math.round(45 + normalized * 1.2), 30, 88);
  team.attack = offset(team.attack);
  team.midfield = offset(team.midfield);
  team.defense = offset(team.defense);
  team.morale = clamp(Math.round(base + 2), 45, 92);
  team.chemistry = team.morale;
}

function recalculateBrazilDivisionsByStrength(list = teams) {
  const brazilTeams = list
    .filter((team) => (team.country || "Brasil") === "Brasil")
    .sort((a, b) => (
      editorStrengthFromTeam(b) - editorStrengthFromTeam(a)
      || templatePower(b) - templatePower(a)
      || String(a.name || "").localeCompare(String(b.name || ""))
    ));
  brazilTeams.forEach((team, index) => {
    team.division = index < 20 ? "A" : index < 40 ? "B" : index < 60 ? "C" : "D";
  });
}

function rebalanceSquadToTeamStrength(team) {
  if (!team || !Array.isArray(team.squad) || !team.squad.length) {
    return;
  }
  enforceStarterWindow(team);
  const targetStrength = configuredStrengthFromTeam(team);
  const range = playerQualityRangeFromStrength(targetStrength);
  const sortedIds = new Map([...team.squad]
    .sort((a, b) => Number(b.starter || false) - Number(a.starter || false) || Number(b.quality || 0) - Number(a.quality || 0))
    .map((player, index) => [player.id, index]));
  for (const [index, player] of team.squad.entries()) {
    const rank = sortedIds.get(player.id) ?? index;
    const starter = Boolean(player.starter);
    const market = player.market || {};
    const mainSpread = Math.max(1, range.max - range.min);
    const reserveFloor = Math.max(0, range.min - Math.max(8, Math.round(mainSpread * 0.9)));
    const variation = ((index * 3 + Number(player.number || 0)) % 3) - 1;
    let quality;
    if (rank < 11) {
      const ratio = rank / 10;
      const profileBonus = market.topWorld ? 2 : market.star ? 1 : 0;
      quality = range.max - mainSpread * ratio + profileBonus + variation;
      player.quality = clamp(Math.round(quality), range.min, range.max);
    } else {
      const reserveRank = rank - 11;
      const reserveSpread = Math.max(1, range.min - reserveFloor);
      quality = range.min - 1 - reserveRank * Math.max(0.8, reserveSpread / 10) + variation;
      player.quality = clamp(Math.round(quality), reserveFloor, Math.max(reserveFloor, range.min - 1));
    }
    player.morale = clamp(Math.round(Number(team.morale || 70) + (starter ? 2 : -1)), 1, 100);
    player.salary = Math.max(Number(player.salary || 0), playerMonthlySalary({ ...player, salary: 0 }));
    player.market = normalizePlayerMarket(player.market, player, team, index, averageSquadQualityServer(team));
  }
  team.strength = calculateTeamStrengthFromSquad(team);
}

function refreshCalculatedTeamStrength(team) {
  if (!team) {
    return 0;
  }
  enforceStarterWindow(team);
  team.strength = calculateTeamStrengthFromSquad(team);
  return team.strength;
}

function calculateTeamStrengthFromSquad(team) {
  const squad = Array.isArray(team?.squad) ? team.squad.filter(Boolean) : [];
  if (squad.length < 11) {
    return configuredStrengthFromTeam(team);
  }
  const ranked = [...squad].sort((a, b) => (
    Number(b.starter || false) - Number(a.starter || false)
    || Number(b.quality || 0) - Number(a.quality || 0)
    || String(a.name || "").localeCompare(String(b.name || ""))
  ));
  let starters = ranked.filter((player) => player.starter).slice(0, 11);
  if (starters.length < 11) {
    const used = new Set(starters.map((player) => player.id));
    starters = starters.concat(ranked.filter((player) => !used.has(player.id)).slice(0, 11 - starters.length));
  }
  const usedStarters = new Set(starters.map((player) => player.id));
  const reserves = ranked.filter((player) => !usedStarters.has(player.id)).slice(0, 7);
  const starterAverage = averagePlayerQuality(starters);
  const reserveAverage = reserves.length ? averagePlayerQuality(reserves) : Math.max(0, starterAverage - 10);
  const coachScore = clampNumber(Number(team.coachQuality ?? 55), 0, 99);
  const chemistryScore = clampNumber(Number(team.chemistry ?? team.morale ?? 70), 0, 99);
  const score = starterAverage * 0.8 + reserveAverage * 0.1 + coachScore * 0.05 + chemistryScore * 0.05;
  return strengthFromSquadScore(score);
}

function averagePlayerQuality(players) {
  if (!players.length) {
    return 0;
  }
  return players.reduce((total, player) => total + Number(player.quality || 0), 0) / players.length;
}

function strengthFromSquadScore(score) {
  const normalized = clampNumber(Number(score || 0), 0, 99);
  for (let index = 0; index < teamStrengthScoreAnchors.length - 1; index += 1) {
    const current = teamStrengthScoreAnchors[index];
    const next = teamStrengthScoreAnchors[index + 1];
    if (normalized >= current.score && normalized <= next.score) {
      const ratio = (normalized - current.score) / Math.max(1, next.score - current.score);
      return clamp(Math.round(current.strength + (next.strength - current.strength) * ratio), 0, 30);
    }
  }
  return normalized < teamStrengthScoreAnchors[0].score ? 0 : 30;
}

function enforceStarterWindow(team) {
  if (!team || !Array.isArray(team.squad)) {
    return;
  }
  const ranked = [...team.squad].sort((a, b) => (
    Number(b.starter || false) - Number(a.starter || false)
    || Number(b.quality || 0) - Number(a.quality || 0)
    || String(a.name || "").localeCompare(String(b.name || ""))
  ));
  ranked.forEach((player, index) => {
    player.starter = index < 11 ? true : index < 16 && Boolean(player.starter);
  });
}

function serieDDefaultsForUf(uf) {
  const defaults = {
    AC: { city: "Rio Branco", stadium: "Florestao", capacity: 12000, colors: ["#00843d", "#ffffff"] },
    AL: { city: "Maceio", stadium: "Rei Pele", capacity: 19000, colors: ["#005eb8", "#ffffff"] },
    AM: { city: "Manaus", stadium: "Arena Amazonia", capacity: 44000, colors: ["#f6c800", "#111111"] },
    AP: { city: "Macapa", stadium: "Zerao", capacity: 10000, colors: ["#005eb8", "#ffffff"] },
    BA: { city: "Salvador", stadium: "Pituacu", capacity: 32000, colors: ["#d71920", "#ffffff"] },
    CE: { city: "Fortaleza", stadium: "Presidente Vargas", capacity: 20000, colors: ["#0055a4", "#d71920"] },
    DF: { city: "Brasilia", stadium: "Serejao", capacity: 25000, colors: ["#60a5fa", "#ffffff"] },
    ES: { city: "Vitoria", stadium: "Kleber Andrade", capacity: 21000, colors: ["#005eb8", "#ffffff"] },
    GO: { city: "Goiania", stadium: "Serrinha", capacity: 14525, colors: ["#00843d", "#ffffff"] },
    MA: { city: "Sao Luis", stadium: "Castelao MA", capacity: 40000, colors: ["#d71920", "#111111"] },
    MG: { city: "Belo Horizonte", stadium: "Independencia", capacity: 23018, colors: ["#111111", "#ffffff"] },
    MS: { city: "Campo Grande", stadium: "Moreninhas", capacity: 4500, colors: ["#00843d", "#ffffff"] },
    MT: { city: "Cuiaba", stadium: "Arena Pantanal", capacity: 44003, colors: ["#f4c430", "#00843d"] },
    PA: { city: "Belem", stadium: "Mangueirao", capacity: 45000, colors: ["#005eb8", "#ffffff"] },
    PB: { city: "Joao Pessoa", stadium: "Almeidao", capacity: 19000, colors: ["#111111", "#ffffff"] },
    PE: { city: "Recife", stadium: "Arena Pernambuco", capacity: 44248, colors: ["#d71920", "#111111"] },
    PI: { city: "Teresina", stadium: "Albertao", capacity: 44000, colors: ["#00843d", "#ffffff"] },
    PR: { city: "Curitiba", stadium: "Vila Capanema", capacity: 20000, colors: ["#111111", "#ffffff"] },
    RJ: { city: "Rio de Janeiro", stadium: "Luso Brasileiro", capacity: 17000, colors: ["#d71920", "#ffffff"] },
    RN: { city: "Natal", stadium: "Arena das Dunas", capacity: 31000, colors: ["#d71920", "#ffffff"] },
    RO: { city: "Porto Velho", stadium: "Aluizio Ferreira", capacity: 7000, colors: ["#00843d", "#ffffff"] },
    RR: { city: "Boa Vista", stadium: "Canarinho", capacity: 3000, colors: ["#005eb8", "#ffffff"] },
    RS: { city: "Porto Alegre", stadium: "Passo D'Areia", capacity: 16000, colors: ["#d71920", "#111111"] },
    SC: { city: "Florianopolis", stadium: "Orlando Scarpelli", capacity: 19908, colors: ["#d71920", "#003da5"] },
    SE: { city: "Aracaju", stadium: "Batistao", capacity: 15575, colors: ["#d71920", "#ffffff"] },
    SP: { city: "Sao Paulo", stadium: "Caninde", capacity: 21000, colors: ["#ffffff", "#d71920"] },
    TO: { city: "Palmas", stadium: "Nilton Santos TO", capacity: 12000, colors: ["#00843d", "#ffffff"] },
    default: { city: "Brasil", stadium: "Municipal", capacity: 10000, colors: ["#0f766e", "#ffffff"] }
  };
  return defaults[uf] || defaults.default;
}

const serieDStateDefaults = {
  AC: { city: "Rio Branco", stadium: "Florestao", capacity: 12000, colors: ["#00843d", "#ffffff"] },
  AL: { city: "Maceio", stadium: "Rei Pele", capacity: 19000, colors: ["#005eb8", "#ffffff"] },
  AM: { city: "Manaus", stadium: "Arena Amazonia", capacity: 44000, colors: ["#f6c800", "#111111"] },
  AP: { city: "Macapa", stadium: "Zerao", capacity: 10000, colors: ["#005eb8", "#ffffff"] },
  BA: { city: "Salvador", stadium: "Pituacu", capacity: 32000, colors: ["#d71920", "#ffffff"] },
  CE: { city: "Fortaleza", stadium: "Presidente Vargas", capacity: 20000, colors: ["#0055a4", "#d71920"] },
  DF: { city: "Brasilia", stadium: "Serejao", capacity: 25000, colors: ["#60a5fa", "#ffffff"] },
  ES: { city: "Vitoria", stadium: "Kleber Andrade", capacity: 21000, colors: ["#005eb8", "#ffffff"] },
  GO: { city: "Goiania", stadium: "Serrinha", capacity: 14525, colors: ["#00843d", "#ffffff"] },
  MA: { city: "Sao Luis", stadium: "Castelao MA", capacity: 40000, colors: ["#d71920", "#111111"] },
  MG: { city: "Belo Horizonte", stadium: "Independencia", capacity: 23018, colors: ["#111111", "#ffffff"] },
  MS: { city: "Campo Grande", stadium: "Moreninhas", capacity: 4500, colors: ["#00843d", "#ffffff"] },
  MT: { city: "Cuiaba", stadium: "Arena Pantanal", capacity: 44003, colors: ["#f4c430", "#00843d"] },
  PA: { city: "Belem", stadium: "Mangueirao", capacity: 45000, colors: ["#005eb8", "#ffffff"] },
  PB: { city: "Joao Pessoa", stadium: "Almeidao", capacity: 19000, colors: ["#111111", "#ffffff"] },
  PE: { city: "Recife", stadium: "Arena Pernambuco", capacity: 44248, colors: ["#d71920", "#111111"] },
  PI: { city: "Teresina", stadium: "Albertao", capacity: 44000, colors: ["#00843d", "#ffffff"] },
  PR: { city: "Curitiba", stadium: "Vila Capanema", capacity: 20000, colors: ["#111111", "#ffffff"] },
  RJ: { city: "Rio de Janeiro", stadium: "Luso Brasileiro", capacity: 17000, colors: ["#d71920", "#ffffff"] },
  RN: { city: "Natal", stadium: "Arena das Dunas", capacity: 31000, colors: ["#d71920", "#ffffff"] },
  RO: { city: "Porto Velho", stadium: "Aluizio Ferreira", capacity: 7000, colors: ["#00843d", "#ffffff"] },
  RR: { city: "Boa Vista", stadium: "Canarinho", capacity: 3000, colors: ["#005eb8", "#ffffff"] },
  RS: { city: "Porto Alegre", stadium: "Passo D'Areia", capacity: 16000, colors: ["#d71920", "#111111"] },
  SC: { city: "Florianopolis", stadium: "Orlando Scarpelli", capacity: 19908, colors: ["#d71920", "#003da5"] },
  SE: { city: "Aracaju", stadium: "Batistao", capacity: 15575, colors: ["#d71920", "#ffffff"] },
  SP: { city: "Sao Paulo", stadium: "Caninde", capacity: 21000, colors: ["#ffffff", "#d71920"] },
  TO: { city: "Palmas", stadium: "Nilton Santos TO", capacity: 12000, colors: ["#00843d", "#ffffff"] },
  default: { city: "Brasil", stadium: "Municipal", capacity: 10000, colors: ["#0f766e", "#ffffff"] }
};

const phaseLabels = {
  lobby: "Sala aberta",
  setup: "Escolha de times",
  planning: "Planejamento da rodada",
  market: "Janela de transferencias",
  halftime: "Intervalo e ajustes",
  live: "Partida ao vivo",
  results: "Resultados da rodada",
  seasonSummary: "Resumo da temporada",
  finished: "Campeonato encerrado"
};

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

const logLevels = { debug: 10, info: 20, warn: 30, error: 40 };
const configuredLogLevel = String(process.env.LOG_LEVEL || "info").toLowerCase();
const activeLogLevel = logLevels[configuredLogLevel] || logLevels.info;

for (const team of teams) {
  rebalanceSquadToTeamStrength(team);
}
recalculateBrazilDivisionsByStrength(teams);

await mkdir(saveDir, { recursive: true });
await loadEditorData();
await loadRooms();

const server = createServer(async (req, res) => {
  let url = null;
  try {
    url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    attachRequestLogger(req, res, url);

    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }

    await serveStatic(req, res, url);
  } catch (error) {
    logError("request_unhandled_error", error, {
      requestId: req.requestId,
      method: req.method,
      path: url?.pathname || req.url || ""
    });
    if (!res.headersSent) {
      sendJson(res, 500, { error: "Erro interno do servidor." });
    } else {
      res.destroy(error);
    }
  }
});

server.on("error", (error) => {
  if (error.code === "EADDRINUSE" && activePort < preferredPort + 20) {
    activePort += 1;
    server.listen(activePort);
    return;
  }
  throw error;
});

server.listen(activePort, () => {
  const localUrl = `http://127.0.0.1:${activePort}`;
  logInfo("server_started", {
    message: `Onze Manager Online rodando em ${localUrl}`,
    url: localUrl,
    port: activePort,
    runtimeDir,
    publicDir,
    saveDir
  });
  if (process.pkg || process.env.OPEN_BROWSER === "1") {
    openBrowser(localUrl);
  }
});

function openBrowser(url) {
  const platform = process.platform;
  const command = platform === "win32" ? "cmd" : platform === "darwin" ? "open" : "xdg-open";
  const args = platform === "win32" ? ["/c", "start", "", url] : [url];
  const child = spawn(command, args, {
    detached: true,
    stdio: "ignore",
    windowsHide: true
  });
  child.unref();
}

function attachRequestLogger(req, res, url) {
  const startedAt = Date.now();
  const requestId = `req_${randomBytes(6).toString("hex")}`;
  req.requestId = requestId;
  logDebug("http_request_started", {
    requestId,
    method: req.method || "GET",
    path: url.pathname,
    queryKeys: [...url.searchParams.keys()],
    roomCode: roomCodeFromPath(url.pathname),
    clientIp: requestClientIp(req),
    userAgent: safeLogText(req.headers["user-agent"], 160)
  });

  res.on("finish", () => {
    const status = Number(res.statusCode || 0);
    const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
    writeLog(level, "http_request_completed", {
      requestId,
      method: req.method || "GET",
      path: url.pathname,
      roomCode: roomCodeFromPath(url.pathname),
      status,
      durationMs: Date.now() - startedAt,
      contentType: safeLogText(res.logContentType || res.getHeader("content-type"), 80),
      error: status >= 400 ? safeLogText(res.errorMessage, 300) : ""
    });
  });
}

function logDebug(event, details = {}) {
  writeLog("debug", event, details);
}

function logInfo(event, details = {}) {
  writeLog("info", event, details);
}

function logWarn(event, details = {}) {
  writeLog("warn", event, details);
}

function logError(event, error, details = {}) {
  writeLog("error", event, {
    ...details,
    errorName: error?.name || "Error",
    errorMessage: error?.message || String(error || ""),
    stack: safeLogText(error?.stack, 2000)
  });
}

function writeLog(level, event, details = {}) {
  if ((logLevels[level] || logLevels.info) < activeLogLevel) {
    return;
  }
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...details
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

function requestClientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || String(req.headers["x-real-ip"] || req.socket?.remoteAddress || "");
}

function roomCodeFromPath(pathname) {
  const match = String(pathname || "").match(/^\/api\/rooms\/([^/]+)/);
  return match ? match[1].toUpperCase() : "";
}

function safeLogText(value, limit = 200) {
  if (value === undefined || value === null) {
    return "";
  }
  return String(value).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, limit);
}

function findOnlineMirrorExecutable() {
  const resourcesDir = typeof process.resourcesPath === "string" ? process.resourcesPath : "";
  const candidates = [
    process.env.OM_ONLINE_EXE,
    resourcesDir ? join(resourcesDir, "online", onlineMirrorExecutableName) : "",
    join(runtimeDir, "online", onlineMirrorExecutableName),
    join(dirname(process.execPath || ""), "online", onlineMirrorExecutableName),
    join(__dirname, "desktop", "online", onlineMirrorExecutableName),
    join(__dirname, "desktop-dist", "online-test-v6", onlineMirrorExecutableName),
    join(__dirname, "desktop-dist", "online-test-v5", onlineMirrorExecutableName),
    join(__dirname, "desktop-dist", "online-test-v4", onlineMirrorExecutableName)
  ].filter(Boolean);

  return candidates.find((candidate) => existsSync(candidate)) || "";
}

function launchOnlineMirror(mode = "menu") {
  const executable = findOnlineMirrorExecutable();
  if (!executable) {
    return {
      ok: false,
      error: "Executavel online Mirror nao encontrado. Gere o build online antes de abrir este modo."
    };
  }

  const args = [];
  if (mode === "host") {
    args.push("-omAutoHost");
  } else if (mode === "client") {
    args.push("-omAutoClient");
  }

  const child = spawn(executable, args, {
    cwd: dirname(executable),
    detached: true,
    stdio: "ignore",
    windowsHide: false
  });
  child.unref();

  return { ok: true, executable };
}

async function loadRooms() {
  let files = [];
  try {
    files = await readdir(saveDir);
  } catch {
    return;
  }

  for (const file of files.filter((name) => name.endsWith(".json"))) {
    try {
      const raw = await readFile(join(saveDir, file), "utf8");
      const room = JSON.parse(raw);
      if (room?.code) {
        room.saveName = cleanSaveName(room.saveName || room.code);
        room.manualSavedAt = room.manualSavedAt || room.updatedAt || room.createdAt || new Date().toISOString();
        room.managers = room.managers || [];
        room.settings = normalizeSettings(room.settings || {});
        for (const manager of room.managers) {
          manager.isBot = Boolean(manager.isBot);
          manager.careerStatus = manager.teamId ? "employed" : (manager.careerStatus || "unemployed");
          manager.previousTeamId = manager.previousTeamId || "";
          manager.reputation = Number(manager.reputation || 50);
          manager.boardConfidence = clampNumber(Number(manager.boardConfidence ?? 80), 0, 100);
          manager.fanConfidence = clampNumber(Number(manager.fanConfidence ?? 80), 0, 100);
          manager.badRun = Number(manager.badRun || 0);
          manager.dismissedCount = Number(manager.dismissedCount || 0);
          manager.firedAt = manager.firedAt || "";
          manager.dismissalReason = manager.dismissalReason || "";
          manager.jobHistory = Array.isArray(manager.jobHistory) ? manager.jobHistory : [];
          manager.notifications = Array.isArray(manager.notifications) ? manager.notifications.slice(-16) : [];
          manager.nextOfferRound = Math.max(0, Math.round(Number(manager.nextOfferRound || 0)));
          manager.lastOfferRound = Math.max(0, Math.round(Number(manager.lastOfferRound || 0)));
          manager.awaitingUnemployedContinue = Boolean(manager.awaitingUnemployedContinue);
          manager.adjustReady = Boolean(manager.adjustReady);
          manager.marketReady = Boolean(manager.marketReady);
          manager.halftimePlan = manager.halftimePlan || null;
          manager.lineup = Array.isArray(manager.lineup) ? manager.lineup : [];
          manager.substitutionsUsed = Number(manager.substitutionsUsed || 0);
          manager.substitutionWindowsUsed = Number(manager.substitutionWindowsUsed || 0);
          manager.tacticalPauseRemainingMs = Math.max(0, Number(manager.tacticalPauseRemainingMs || 0));
          manager.matchBench = Array.isArray(manager.matchBench) ? manager.matchBench : [];
          manager.substitutedOutIds = Array.isArray(manager.substitutedOutIds) ? manager.substitutedOutIds : [];
          manager.penaltyTakerId = manager.penaltyTakerId || "";
          manager.livePauseReady = Boolean(manager.livePauseReady);
          manager.livePauseEditing = Boolean(manager.livePauseEditing);
          manager.livePauseWindowCounted = Boolean(manager.livePauseWindowCounted);
        }
        room.liveRound = room.liveRound || null;
        room.livePausedAt = Number(room.livePausedAt || 0);
        room.livePauseManagerId = room.livePauseManagerId || "";
        room.livePauseMatchIndex = Number.isFinite(Number(room.livePauseMatchIndex)) ? Number(room.livePauseMatchIndex) : -1;
        room.livePauseLastTickAt = Number(room.livePauseLastTickAt || room.livePausedAt || 0);
        room.completedTransferWindowRounds = Array.isArray(room.completedTransferWindowRounds)
          ? [...new Set(room.completedTransferWindowRounds.map((round) => Math.max(1, Math.round(Number(round || 0)))).filter(Boolean))]
          : [];
        room.history = Array.isArray(room.history) ? room.history : [];
        room.seasonSummaries = Array.isArray(room.seasonSummaries) ? room.seasonSummaries : [];
        room.lastSeasonSummary = room.lastSeasonSummary || null;
        room.qualificationState = normalizeQualificationState(room.qualificationState, Number(room.settings?.seasonStart || room.seasonYear || 2026));
        room.competitionState = room.competitionState || buildCompetitionState(groupManagersByDivision(room.managers));
        room.competitionState.serieB = room.competitionState.serieB || { playoffsGenerated: false, directPromotedTeamIds: [], playoffSeedOrder: [] };
        room.competitionState.serieC = room.competitionState.serieC || { phase2Generated: false, finalGenerated: false, phase2Groups: [] };
        room.competitionState.serieD = room.competitionState.serieD || { groups: [], generatedStages: {} };
        room.competitionState.serieD.generatedStages = room.competitionState.serieD.generatedStages || {};
        if (needsBrasileiraoFixtureRegroup(room) || needsSerieDGroupUpgrade(room)) {
          room.competitionState = buildCompetitionState(groupManagersByDivision(room.managers));
          room.fixtures = generateDivisionFixtures(room);
          room.currentRound = 1;
          room.liveRound = null;
        }
        room.eventLog = room.eventLog || [];
        restoreTeamState(room.teamState);
        refreshOnline(room, Date.now());
        rooms.set(room.code, room);
      }
    } catch (error) {
      console.warn(`Nao foi possivel carregar ${file}:`, error.message);
    }
  }
}

function buildOnlineSeed() {
  for (const team of teams) {
    refreshCalculatedTeamStrength(team);
  }

  return {
    schemaVersion: 1,
    game: "Onze Manager Online",
    exportedAt: new Date().toISOString(),
    seasonYear: 2026,
    clubs: teams
      .filter((team) => !team.stateOnly)
      .map(onlineSeedClub)
  };
}

function onlineSeedClub(team) {
  const strength = editorStrengthFromTeam(team);
  return {
    id: team.id,
    name: team.name,
    shortName: team.shortName || team.name,
    country: team.country || "Brasil",
    uf: team.uf || inferTeamUf(team),
    city: team.city || "",
    division: team.division || "D",
    serieDGroupId: team.serieDGroupId || "",
    serieDGroupName: team.serieDGroupName || "",
    serieDOrder: Number.isFinite(Number(team.serieDOrder)) ? Number(team.serieDOrder) : 0,
    stadium: team.stadium || "Estadio",
    capacity: Math.max(500, Math.round(Number(team.capacity || 10000))),
    strength,
    morale: clamp(Math.round(Number(team.morale || 70)), 1, 100),
    attack: clamp(Math.round(Number(team.attack || internalPowerFromEditorStrength(strength))), 1, 99),
    midfield: clamp(Math.round(Number(team.midfield || internalPowerFromEditorStrength(strength))), 1, 99),
    defense: clamp(Math.round(Number(team.defense || internalPowerFromEditorStrength(strength))), 1, 99),
    budget: Number(team.budget || 0),
    financialPower: Number(team.financialPower || team.budget || 1),
    colors: Array.isArray(team.colors) ? team.colors.slice(0, 2) : [],
    squad: (team.squad || []).map((player, index) => onlineSeedPlayer(team, player, index))
  };
}

function onlineSeedPlayer(team, player, index) {
  const market = player?.market || {};
  return {
    id: String(player?.id || `${team.id}-${index + 1}`),
    name: cleanName(player?.name || `Jogador ${index + 1}`),
    number: clamp(Math.round(Number(player?.number || index + 1)), 1, 99),
    position: normalizeEditablePosition(player?.position),
    side: ["E", "D"].includes(String(player?.side || "").toUpperCase()) ? String(player.side).toUpperCase() : "",
    age: clamp(Math.round(Number(player?.age || 24)), 15, 45),
    overall: clamp(Math.round(Number(player?.quality ?? player?.overall ?? 40)), 0, 89),
    salaryThousands: Math.max(0, Math.round(Number(player?.salary || playerMonthlySalary(player || {})))),
    fitness: clamp(Math.round(Number(player?.fitness ?? 100)), 1, 100),
    morale: clamp(Math.round(Number(player?.morale ?? team?.morale ?? 70)), 1, 100),
    suspendedRounds: Math.max(0, Math.round(Number(player?.suspendedRounds || 0))),
    injuredRounds: Math.max(0, Math.round(Number(player?.injuredRounds || 0))),
    yellowCards: clamp(Math.round(Number(player?.yellowCards || 0)), 0, 3),
    starter: Boolean(player?.starter),
    traits: Array.isArray(player?.traits) ? player.traits.slice(0, 3).map((trait) => String(trait || "")) : normalizePlayerTraits(null, player?.position, index),
    market: {
      star: Boolean(market.star),
      topWorld: Boolean(market.topWorld),
      listed: Boolean(market.listed),
      loanListed: Boolean(market.loan || market.loanListed)
    }
  };
}

async function handleApi(req, res, url) {
  const parts = url.pathname.split("/").filter(Boolean);
  const method = req.method || "GET";

  if (method === "GET" && url.pathname === "/api/teams") {
    for (const team of teams) {
      refreshCalculatedTeamStrength(team);
    }
    sendJson(res, 200, { teams });
    return;
  }

  if (method === "GET" && url.pathname === "/api/online-seed") {
    sendJson(res, 200, buildOnlineSeed());
    return;
  }

  if (method === "GET" && url.pathname === "/api/online-mirror/status") {
    const executable = findOnlineMirrorExecutable();
    sendJson(res, 200, {
      available: Boolean(executable),
      executable
    });
    return;
  }

  if (method === "POST" && url.pathname === "/api/online-mirror/launch") {
    const body = await readJson(req);
    const result = launchOnlineMirror(String(body.mode || "menu"));
    if (!result.ok) {
      sendJson(res, 404, { error: result.error });
      return;
    }
    sendJson(res, 200, {
      launched: true,
      executable: result.executable
    });
    return;
  }

  if (method === "GET" && url.pathname === "/api/editor") {
    sendJson(res, 200, { teams: teams.map(publicEditorTeam) });
    return;
  }

  if (method === "POST" && url.pathname === "/api/editor/team") {
    const body = await readJson(req);
    const team = teamById.get(String(body.teamId || ""));
    if (!team) {
      sendJson(res, 404, { error: "Time nao encontrado." });
      return;
    }
    updateEditableTeam(team, body.team || {});
    rebalanceSquadToTeamStrength(team);
    recalculateBrazilDivisionsByStrength(teams);
    for (const item of teams) {
      syncEditableTeamTemplate(item);
      syncReferenceSquadFromEditable(item);
    }
    await saveEditorData();
    sendJson(res, 200, { team: publicEditorTeam(team), teams: teams.map(publicEditorTeam) });
    return;
  }

  if (method === "POST" && url.pathname === "/api/editor/player") {
    const body = await readJson(req);
    const team = teamById.get(String(body.teamId || ""));
    if (!team) {
      sendJson(res, 404, { error: "Time nao encontrado." });
      return;
    }
    const player = upsertEditablePlayer(team, body.player || {});
    refreshCalculatedTeamStrength(team);
    recalculateBrazilDivisionsByStrength(teams);
    for (const item of teams) {
      syncEditableTeamTemplate(item);
      syncReferenceSquadFromEditable(item);
    }
    await saveEditorData();
    sendJson(res, 200, { player, team: publicEditorTeam(team), teams: teams.map(publicEditorTeam) });
    return;
  }

  if (method === "POST" && url.pathname === "/api/editor/player/delete") {
    const body = await readJson(req);
    const team = teamById.get(String(body.teamId || ""));
    if (!team) {
      sendJson(res, 404, { error: "Time nao encontrado." });
      return;
    }
    const playerId = String(body.playerId || "");
    team.squad = team.squad.filter((player) => player.id !== playerId);
    refreshCalculatedTeamStrength(team);
    recalculateBrazilDivisionsByStrength(teams);
    for (const item of teams) {
      syncEditableTeamTemplate(item);
      syncReferenceSquadFromEditable(item);
    }
    await saveEditorData();
    sendJson(res, 200, { team: publicEditorTeam(team), teams: teams.map(publicEditorTeam) });
    return;
  }

  if (method === "GET" && url.pathname === "/api/saves") {
    const saves = [...rooms.values()]
      .map((room) => {
        const human = humanManagers(room)[0] || null;
        const team = teamById.get(human?.teamId || human?.previousTeamId || "");
        const titles = (room.seasonSummaries || []).reduce((total, summary) => (
          total + (summary.competitions || []).filter((competition) => competition.champion?.teamId === team?.id).length
        ), 0);
        return {
          code: room.code,
          saveName: room.saveName || room.code,
          phase: room.phase,
          phaseLabel: phaseLabels[room.phase] || room.phase,
          players: humanManagers(room).length,
          maxPlayers: room.settings.maxPlayers,
          mode: room.settings.mode,
          coachName: human?.coachName || human?.managerName || "",
          teamName: team?.name || "Sem clube",
          teamColors: team?.colors || [],
          seasonYear: Number(room.settings?.seasonStart || room.seasonYear || 2026),
          division: team?.division || "",
          budget: Number(team?.budget || 0),
          titles,
          updatedAt: room.updatedAt,
          manualSavedAt: room.manualSavedAt || "",
          createdAt: room.createdAt || ""
        };
      })
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    sendJson(res, 200, { saves });
    return;
  }

  if (method === "POST" && url.pathname === "/api/rooms") {
    const body = await readJson(req);
    const managerName = cleanName(body.managerName || body.hostName || "Jogador");
    const saveName = cleanSaveName(body.saveName || "");
    if (!saveName) {
      sendJson(res, 400, { error: "Informe um nome para salvar o jogo." });
      return;
    }
    const maxPlayers = clamp(Number(body.maxPlayers || 4), 2, 4);
    resetTeamStateForNewCareer();
    const now = Date.now();
    const managerId = makeId("mgr");
    const code = makeRoomCode();
    const room = {
      version: 1,
      code,
      saveName,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      manualSavedAt: new Date(now).toISOString(),
      hostManagerId: managerId,
      settings: normalizeSettings({ ...body, maxPlayers, mode: "online" }),
      phase: "lobby",
      phaseStartedAt: null,
      phaseEndsAt: null,
      pausedAt: null,
      requiredManagerIds: [],
      currentRound: 0,
      fixtures: [],
      standings: {},
      results: [],
      history: [],
      seasonSummaries: [],
      qualificationState: null,
      eventLog: [],
      completedTransferWindowRounds: [],
      managers: [newManager(managerId, managerName, now)]
    };

    pushLog(room, `${managerName} criou a sala ${code}.`);
    rooms.set(code, room);
    await saveRoom(room);
    logInfo("room_created", {
      requestId: req.requestId,
      code,
      mode: "online",
      managerId,
      maxPlayers,
      saveName,
      activeRooms: rooms.size
    });
    sendJson(res, 201, { managerId, room: publicRoom(room, managerId) });
    return;
  }

  if (method === "POST" && url.pathname === "/api/local-careers") {
    const body = await readJson(req);
    const managerName = cleanName(body.managerName || "Jogador");
    const saveName = cleanSaveName(body.saveName || "");
    if (!saveName) {
      sendJson(res, 400, { error: "Informe um nome para salvar o jogo." });
      return;
    }
    resetTeamStateForNewCareer();
    const now = Date.now();
    const managerId = makeId("mgr");
    const code = makeRoomCode();
    const room = {
      version: 2,
      code,
      saveName,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      manualSavedAt: new Date(now).toISOString(),
      hostManagerId: managerId,
      settings: normalizeSettings({
        maxPlayers: 1,
        mode: "local",
        setupSeconds: body.setupSeconds || 0,
        planningSeconds: body.planningSeconds || 0,
        halftimeSeconds: body.halftimeSeconds ?? defaultTimings.halftimeSeconds,
        resultsSeconds: body.resultsSeconds || 0,
        marketSeconds: body.marketSeconds ?? defaultTimings.marketSeconds,
        transferWindowCount: body.transferWindowCount ?? defaultTimings.transferWindowCount,
        marketMode: body.marketMode || "windows",
        matchSpeed: body.matchSpeed || defaultTimings.matchSpeed,
        seasonStart: body.seasonStart || 2026,
        salarySystem: body.salarySystem || "monthly",
        strengthSystem: body.strengthSystem || "individual",
        coachChanges: body.coachChanges || "yes"
      }),
      phase: "setup",
      phaseStartedAt: null,
      phaseEndsAt: null,
      pausedAt: null,
      requiredManagerIds: [managerId],
      currentRound: 0,
      fixtures: [],
      standings: {},
      results: [],
      history: [],
      seasonSummaries: [],
      lastSeasonSummary: null,
      qualificationState: null,
      eventLog: [],
      completedTransferWindowRounds: [],
      managers: [newManager(managerId, managerName, now)]
    };

    pushLog(room, `${managerName} iniciou uma carreira local.`);
    beginPhase(room, "setup");
    rooms.set(code, room);
    await saveRoom(room);
    logInfo("local_career_created", {
      requestId: req.requestId,
      code,
      mode: "local",
      managerId,
      saveName,
      matchSpeed: room.settings.matchSpeed,
      seasonStart: room.settings.seasonStart,
      marketMode: room.settings.marketMode,
      activeRooms: rooms.size
    });
    sendJson(res, 201, { managerId, room: publicRoom(room, managerId) });
    return;
  }

  if (parts[0] === "api" && parts[1] === "rooms" && parts[2]) {
    const code = parts[2].toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      logWarn("room_not_found", {
        requestId: req.requestId,
        code,
        method,
        action: parts[3] || "",
        activeRooms: rooms.size
      });
      sendJson(res, 404, { error: "Sala nao encontrada." });
      return;
    }

    if (method === "GET" && parts[3] === "state") {
      const managerId = url.searchParams.get("managerId");
      markSeen(room, managerId);
      const changed = tickRoom(room);
      const livePauseTickOnly = room.phase === "live" && room.livePausedAt;
      if (changed && !livePauseTickOnly) {
        await saveRoom(room);
        resetLivePauseTickAfterPersistence(room);
      }
      sendJson(res, 200, { room: publicRoom(room, managerId, { view: url.searchParams.get("view") || "" }) });
      return;
    }

    if (method !== "POST") {
      sendJson(res, 405, { error: "Metodo nao permitido." });
      return;
    }

    const body = await readJson(req);
    const managerId = body.managerId;

    if (parts[3] === "join") {
      if (body.managerId && room.managers.some((manager) => manager.id === body.managerId)) {
        markSeen(room, body.managerId);
        const changed = tickRoom(room);
        if (changed) {
          await saveRoom(room);
        }
        logInfo("room_rejoined", {
          requestId: req.requestId,
          code,
          mode: room.settings?.mode || "",
          managerId: body.managerId,
          phase: room.phase
        });
        sendJson(res, 200, { managerId: body.managerId, room: publicRoom(room, body.managerId) });
        return;
      }

      if (room.phase !== "lobby") {
        sendJson(res, 409, { error: "Esta partida ja foi bloqueada. Para retomar, use o mesmo navegador usado antes." });
        return;
      }

      if (isLocalRoom(room)) {
        sendJson(res, 409, { error: "Carreira local nao aceita entrada online." });
        return;
      }

      if (humanManagers(room).length >= room.settings.maxPlayers) {
        sendJson(res, 409, { error: "Sala cheia." });
        return;
      }

      const now = Date.now();
      const name = cleanName(body.managerName || "Jogador");
      const newId = makeId("mgr");
      room.managers.push(newManager(newId, name, now));
      pushLog(room, `${name} entrou na sala.`);
      await saveRoom(room);
      logInfo("room_joined", {
        requestId: req.requestId,
        code,
        mode: room.settings?.mode || "",
        managerId: newId,
        players: humanManagers(room).length,
        maxPlayers: room.settings.maxPlayers
      });
      sendJson(res, 200, { managerId: newId, room: publicRoom(room, newId) });
      return;
    }

    const manager = requireManager(room, managerId);
    if (!manager) {
      logWarn("room_manager_rejected", {
        requestId: req.requestId,
        code,
        managerId: managerId || "",
        action: parts[3] || "",
        phase: room.phase
      });
      sendJson(res, 403, { error: "Jogador nao reconhecido nesta sala." });
      return;
    }

    markSeen(room, managerId);
    let changed = tickRoom(room);

    if (parts[3] === "start") {
      if (room.hostManagerId !== managerId) {
        sendJson(res, 403, { error: "Somente o dono da sala pode iniciar." });
        return;
      }
      if (room.phase === "lobby") {
        if (!isLocalRoom(room) && humanManagers(room).length < 2) {
          sendJson(res, 409, { error: "Sao necessarios pelo menos 2 jogadores." });
          return;
        }

        room.requiredManagerIds = humanManagers(room).map((item) => item.id);
        beginPhase(room, "setup");
        pushLog(room, "A escolha de times comecou.");
        logInfo("room_setup_started", {
          requestId: req.requestId,
          code,
          mode: room.settings?.mode || "",
          managerId,
          players: humanManagers(room).length
        });
        changed = true;
      } else if (room.phase === "setup") {
        if (!isLocalRoom(room) && !allHumans(room, (item) => item.ready && item.teamId && item.coachName)) {
          sendJson(res, 409, { error: "Todos precisam estar prontos antes do dono iniciar." });
          return;
        }
        completeSetup(room);
        pushLog(room, "O dono iniciou a temporada com todos prontos.");
        logInfo("season_started", {
          requestId: req.requestId,
          code,
          mode: room.settings?.mode || "",
          managerId,
          round: room.currentRound,
          fixtures: room.fixtures.length
        });
        changed = true;
      } else {
        sendJson(res, 409, { error: "A sala ja foi iniciada." });
        return;
      }
    } else if (parts[3] === "settings") {
      if (room.hostManagerId !== managerId) {
        sendJson(res, 403, { error: "Somente o dono da sala pode alterar os tempos." });
        return;
      }

      room.settings = normalizeSettings({ ...room.settings, ...body, mode: isLocalRoom(room) ? "local" : "online" });
      if (room.phaseEndsAt && !room.pausedAt) {
        room.phaseStartedAt = Date.now();
        room.phaseEndsAt = Date.now() + phaseDuration(room, room.phase) * 1000;
      }
      pushLog(room, "As opcoes da partida foram atualizadas.");
      logInfo("room_settings_updated", {
        requestId: req.requestId,
        code,
        mode: room.settings?.mode || "",
        managerId,
        phase: room.phase,
        matchSpeed: room.settings.matchSpeed,
        marketMode: room.settings.marketMode
      });
      changed = true;
    } else if (parts[3] === "select") {
      if (room.phase !== "setup") {
        sendJson(res, 409, { error: "A escolha de times nao esta aberta." });
        return;
      }

      const teamId = String(body.teamId || "");
      if (!teamById.has(teamId)) {
        sendJson(res, 400, { error: "Time invalido." });
        return;
      }

      const takenByOther = room.managers.some((item) => item.id !== managerId && item.teamId === teamId);
      if (takenByOther) {
        sendJson(res, 409, { error: "Esse time ja foi escolhido." });
        return;
      }

      manager.teamId = teamId;
      const team = teamById.get(teamId);
      manager.seasonGoal = normalizeSeasonGoal(body.seasonGoal, team);
      manager.competitionGoals = normalizeCompetitionGoals(room, manager, team, body.competitionGoals);
      manager.coachName = cleanName(body.coachName || manager.managerName || "Tecnico");
      manager.careerStatus = "employed";
      manager.previousTeamId = "";
      manager.badRun = 0;
      manager.lastConfidenceMatchKey = "";
      manager.boardConfidence = initialBoardConfidence(manager, team, manager.seasonGoal, room);
      manager.fanConfidence = initialFanConfidence(manager, team, manager.seasonGoal, room);
      manager.confidenceInitialized = true;
      manager.nextOfferRound = 0;
      manager.lastOfferRound = 0;
      manager.dismissalReason = "";
      manager.firedAt = "";
      manager.ready = true;
      addManagerNotification(manager, "career", "Novo trabalho iniciado", `${team.name} confirmou voce como tecnico. Metas: ${competitionGoalsSummary(room, manager, team)}.`, {
        teamIds: [teamId],
        priority: "normal"
      });
      pushLog(room, `${manager.managerName} escolheu ${team.name} com metas: ${competitionGoalsSummary(room, manager, team)}.`);
      logInfo("team_selected", {
        requestId: req.requestId,
        code,
        mode: room.settings?.mode || "",
        managerId,
        teamId,
        teamName: team.name,
        phase: room.phase
      });
      changed = true;
      if (isLocalRoom(room)) {
        completeSetup(room);
        logInfo("local_career_setup_completed", {
          requestId: req.requestId,
          code,
          managerId,
          teamId,
          round: room.currentRound,
          fixtures: room.fixtures.length
        });
      }
    } else if (parts[3] === "plan") {
      if (room.phase !== "planning") {
        sendJson(res, 409, { error: "A rodada nao esta em planejamento." });
        return;
      }
      if (!manager.teamId) {
        sendJson(res, 409, { error: "Voce esta sem clube. Abra a Central de Empregos para assumir um novo time." });
        return;
      }

      manager.plan = normalizePlan(body.plan);
      manager.lineup = normalizeLineup(manager, body.lineup);
      manager.lineupPositions = normalizeLineupPositions(manager, body.lineupPositions);
      manager.matchBench = matchBench(manager);
      manager.penaltyTakerId = normalizePenaltyTaker(manager, body.penaltyTakerId || body.plan?.penaltyTakerId || "");
      manager.ready = true;
      pushLog(room, `${manager.managerName} enviou o plano da rodada ${room.currentRound}.`);
      logInfo("match_plan_submitted", {
        requestId: req.requestId,
        code,
        mode: room.settings?.mode || "",
        managerId,
        teamId: manager.teamId,
        round: room.currentRound,
        formation: manager.plan?.formation || ""
      });
      changed = true;
      if (allManagers(room, (item) => item.ready)) {
        beginLiveRound(room);
        logInfo("live_round_started", {
          requestId: req.requestId,
          code,
          mode: room.settings?.mode || "",
          round: room.currentRound,
          matches: room.liveRound?.matches?.length || 0
        });
      }
    } else if (parts[3] === "halftime") {
      if (room.phase !== "halftime") {
        sendJson(res, 409, { error: "Os ajustes de intervalo nao estao abertos." });
        return;
      }
      if (!manager.teamId) {
        sendJson(res, 409, { error: "Voce esta sem clube nesta rodada." });
        return;
      }

      manager.halftimePlan = normalizePlan(body.plan);
      const halftimeSubs = normalizeSubstitutionRequests(body.substitutions);
      if (halftimeSubs.length) {
        const subResult = applyMatchSubstitutions(room, manager, halftimeSubs, { countWindow: false });
        if (!subResult.ok) {
          sendJson(res, 409, { error: subResult.error });
          return;
        }
        appendSubstitutionEvents(room, manager, subResult.substitutions, publicLiveMinute(room));
      } else if (Array.isArray(body.lineup)) {
        manager.lineup = normalizeLineup(manager, body.lineup || manager.lineup);
      }
      manager.lineupPositions = normalizeLineupPositions(manager, body.lineupPositions || manager.lineupPositions);
      manager.penaltyTakerId = normalizePenaltyTaker(manager, body.penaltyTakerId || body.plan?.penaltyTakerId || manager.penaltyTakerId || "");
      manager.adjustReady = true;
      pushLog(room, `${manager.managerName} confirmou os ajustes de intervalo.`);
      changed = true;
      if (allActiveFixtureHumansReady(room, (item) => item.adjustReady)) {
        beginSecondHalf(room);
      }
    } else if (parts[3] === "market-ready") {
      if (room.phase !== "market") {
        sendJson(res, 409, { error: "A janela de transferencia nao esta aberta." });
        return;
      }

      manager.marketReady = true;
      pushLog(room, `${manager.managerName} marcou pronto na janela de transferencia.`);
      changed = true;
      if (allMarketManagersReady(room)) {
        closeTransferWindow(room);
      }
    } else if (parts[3] === "next") {
      if (room.phase !== "results") {
        sendJson(res, 409, { error: "Nao ha resultados aguardando confirmacao." });
        return;
      }

      manager.acknowledgedResults = true;
      changed = true;
      if (allManagers(room, (item) => item.acknowledgedResults)) {
        advanceAfterResults(room);
      }
    } else if (parts[3] === "next-season") {
      if (room.phase !== "seasonSummary") {
        sendJson(res, 409, { error: "A temporada atual ainda nao foi encerrada." });
        return;
      }
      startNextSeason(room);
      changed = true;
    } else if (parts[3] === "save") {
      room.manualSavedAt = new Date().toISOString();
      pushLog(room, `${manager.managerName} salvou o jogo manualmente.`);
      logInfo("room_saved_manually", {
        requestId: req.requestId,
        code,
        mode: room.settings?.mode || "",
        managerId,
        phase: room.phase,
        round: room.currentRound
      });
      changed = true;
    } else if (parts[3] === "job") {
      if (room.phase === "live" || room.phase === "setup" || room.phase === "lobby") {
        sendJson(res, 409, { error: "A Central de Empregos abre entre uma partida e outra." });
        return;
      }
      if (manager.isBot) {
        sendJson(res, 403, { error: "Somente jogadores humanos podem assumir novos clubes." });
        return;
      }

      const teamId = String(body.teamId || "");
      const offer = publicJobOffers(room, manager).find((item) => item.teamId === teamId);
      if (!offer) {
        sendJson(res, 409, { error: "Esse clube nao tem interesse neste momento." });
        return;
      }

      acceptJob(room, manager, teamId, { seasonGoal: body.seasonGoal, competitionGoals: body.competitionGoals });
      changed = true;
    } else if (parts[3] === "live-pause") {
      if (room.phase !== "live" || !room.liveRound) {
        sendJson(res, 409, { error: "A partida nao esta em andamento." });
        return;
      }
      if (!manager.teamId) {
        sendJson(res, 409, { error: "Voce precisa estar em uma partida para pausar." });
        return;
      }
      const matchIndex = Number(body.matchIndex);
      const match = liveMatchByIndex(room, matchIndex);
      if (!match || (match.homeTeamId !== manager.teamId && match.awayTeamId !== manager.teamId)) {
        sendJson(res, 409, { error: "Voce so pode parar o jogo do seu time." });
        return;
      }
      if (room.livePausedAt) {
        const readyState = setLivePauseReady(room, manager, false);
        if (!readyState.ok) {
          sendJson(res, 409, { error: readyState.error });
          return;
        }
        pushLog(room, `${manager.managerName} tambem entrou em ajustes durante a parada.`);
        changed = true;
      } else {
        const pauseLimit = substitutionWindowLimit(room);
        ensureTacticalPauseBalance(room, manager);
        if (Number(manager.substitutionWindowsUsed || 0) >= pauseLimit) {
          sendJson(res, 409, { error: `Seu time ja usou as ${pauseLimit} paradas de substituicao.` });
          return;
        }
        if (Number(manager.tacticalPauseRemainingMs || 0) <= 0) {
          sendJson(res, 409, { error: "Seu tempo de pausa tatica nesta partida acabou." });
          return;
        }
        startLivePauseSession(room, manager, matchIndex);
        pushLog(room, `${manager.managerName} pediu parada no jogo do ${teamById.get(manager.teamId)?.shortName || "time"}.`);
        changed = true;
      }
    } else if (parts[3] === "live-ready") {
      if (room.phase !== "live" || !room.livePausedAt) {
        sendJson(res, 409, { error: "Nao ha pausa aberta." });
        return;
      }
      const readyState = setLivePauseReady(room, manager, body.ready !== false);
      if (!readyState.ok) {
        sendJson(res, 409, { error: readyState.error });
        return;
      }
      pushLog(room, body.ready === false
        ? `${manager.managerName} abriu os ajustes durante a parada.`
        : `${manager.managerName} ficou pronto na parada.`);
      changed = tickLivePause(room, Date.now()) || true;
    } else if (parts[3] === "live-resume") {
      if (room.phase !== "live" || !room.livePausedAt) {
        sendJson(res, 409, { error: "Nao ha parada aberta." });
        return;
      }
      const readyState = setLivePauseReady(room, manager, true);
      if (!readyState.ok) {
        sendJson(res, 409, { error: readyState.error });
        return;
      }
      pushLog(room, `${manager.managerName} ficou pronto na parada.`);
      changed = tickLivePause(room, Date.now()) || true;
    } else if (parts[3] === "live-adjust") {
      if (room.phase !== "live" || !room.livePausedAt) {
        sendJson(res, 409, { error: "Pare o jogo antes de alterar." });
        return;
      }
      if (!manager.teamId || !managerLiveMatch(room, manager)) {
        sendJson(res, 409, { error: "Voce precisa estar em uma partida para alterar." });
        return;
      }
      if (manager.livePauseReady && !manager.livePauseEditing) {
        const readyState = setLivePauseReady(room, manager, false);
        if (!readyState.ok) {
          sendJson(res, 409, { error: readyState.error });
          return;
        }
      }
      const windowState = consumeLivePauseWindow(room, manager);
      if (!windowState.ok) {
        sendJson(res, 409, { error: windowState.error });
        return;
      }
      tickLivePause(room, Date.now());
      if (Number(manager.tacticalPauseRemainingMs || 0) <= 0 && !manager.livePauseEditing) {
        sendJson(res, 409, { error: "Seu tempo de pausa tatica acabou." });
        return;
      }
      const plan = normalizePlan(body.plan);
      const substitutions = normalizeSubstitutionRequests(body.substitutions);
      const subResult = substitutions.length
        ? applyMatchSubstitutions(room, manager, substitutions, { countWindow: false })
        : { ok: true, substitutions: [] };
      if (!subResult.ok) {
        sendJson(res, 409, { error: subResult.error });
        return;
      }
      manager.halftimePlan = plan;
      manager.plan = { ...matchPlan(manager), ...plan };
      manager.lineupPositions = normalizeLineupPositions(manager, body.lineupPositions || manager.lineupPositions);
      manager.penaltyTakerId = normalizePenaltyTaker(manager, body.penaltyTakerId || body.plan?.penaltyTakerId || manager.penaltyTakerId || "");
      manager.livePauseReady = true;
      manager.livePauseEditing = false;
      appendSubstitutionEvents(room, manager, subResult.substitutions, publicLiveMinute(room));
      pushLog(room, `${manager.managerName} ficou pronto apos ajustes.`);
      changed = tickLivePause(room, Date.now()) || true;
    } else if (parts[3] === "youth") {
      if (!manager.teamId) {
        sendJson(res, 409, { error: "Voce precisa estar empregado para mexer nos juniores." });
        return;
      }
      const team = teamById.get(manager.teamId);
      if (!team) {
        sendJson(res, 404, { error: "Clube nao encontrado." });
        return;
      }
      const playerId = String(body.playerId || "");
      const operation = String(body.operation || "");
      ensureYouthAcademyForTeam(team, Number(room.settings?.seasonStart || room.seasonYear || 2026), 10);
      if (operation === "promote") {
        const promoted = promoteYouthPlayer(team, playerId, Number(room.settings?.seasonStart || room.seasonYear || 2026));
        if (!promoted) {
          sendJson(res, 404, { error: "Junior nao encontrado." });
          return;
        }
        pushLog(room, `${team.shortName} promoveu ${promoted.name} da base.`);
        changed = true;
      } else if (operation === "reject") {
        const before = team.youthAcademy.length;
        team.youthAcademy = team.youthAcademy.filter((player) => player.id !== playerId);
        if (team.youthAcademy.length === before) {
          sendJson(res, 404, { error: "Junior nao encontrado." });
          return;
        }
        ensureYouthAcademyForTeam(team, Number(room.settings?.seasonStart || room.seasonYear || 2026), 10);
        pushLog(room, `${team.shortName} dispensou um jogador da base.`);
        changed = true;
      } else {
        sendJson(res, 400, { error: "Operacao de juniores invalida." });
        return;
      }
    } else if (parts[3] === "stadium") {
      if (!manager.teamId) {
        sendJson(res, 409, { error: "Voce precisa estar empregado para mexer no estadio." });
        return;
      }
      const team = teamById.get(manager.teamId);
      if (!team) {
        sendJson(res, 404, { error: "Clube nao encontrado." });
        return;
      }
      const ticketPrice = clamp(Number(body.ticketPrice || team.ticketPrice || defaultTicketPrice(team)), 5, 300);
      const capacityIncrease = clamp(Math.round(Number(body.capacityIncrease || 0)), 0, 20000);
      const expansionCost = Number((capacityIncrease * 0.00018).toFixed(2));
      if (capacityIncrease > 0 && team.budget < expansionCost) {
        sendJson(res, 409, { error: `Caixa insuficiente. A obra custa ${expansionCost.toLocaleString("pt-BR")} mi.` });
        return;
      }
      team.ticketPrice = ticketPrice;
      if (capacityIncrease > 0) {
        team.capacity = Number(team.capacity || 0) + capacityIncrease;
        team.budget = Number((team.budget - expansionCost).toFixed(2));
      }
      pushLog(room, `${team.shortName} ajustou ingresso para R$ ${ticketPrice}${capacityIncrease ? ` e ampliou ${capacityIncrease} lugares` : ""}.`);
      changed = true;
    } else if (parts[3] === "offer") {
      if (!marketIsOpen(room)) {
        const error = normalizeSettings(room.settings || {}).marketMode === "free"
          ? "O mercado abre entre uma partida e outra."
          : "Mercado fechado. Aguarde a proxima janela de transferencia.";
        sendJson(res, 409, { error });
        return;
      }
      if (!manager.teamId) {
        sendJson(res, 409, { error: "Voce precisa estar empregado para fazer oferta." });
        return;
      }

      const buyerTeam = teamById.get(manager.teamId);
      const sellerTeam = teamById.get(String(body.sellerTeamId || ""));
      const playerId = String(body.playerId || "");
      const amount = Math.round(Number(body.amount || 0));
      const salary = Math.round(Number(body.salary || 0));
      const loan = Boolean(body.loan);
      if (!buyerTeam || !sellerTeam || buyerTeam.id === sellerTeam.id) {
        sendJson(res, 400, { error: "Oferta invalida." });
        return;
      }

      const playerIndex = sellerTeam.squad.findIndex((player) => player.id === playerId);
      const player = sellerTeam.squad[playerIndex];
      if (!player) {
        sendJson(res, 404, { error: "Jogador nao encontrado." });
        return;
      }

      const sellerOwner = currentTeamManager(room, sellerTeam.id);
      if (sellerOwner && !sellerOwner.isBot) {
        sendJson(res, 409, { error: "Oferta enviada ao tecnico humano. A resposta online sera adicionada em uma proxima etapa." });
        return;
      }
      const decision = evaluateTransferOffer(room, buyerTeam, sellerTeam, player, amount, salary, { loan });
      if (!decision.accepted) {
        sendJson(res, 409, { error: decision.error });
        return;
      }
      if (buyerTeam.budget * 1000 < amount + salary * 2) {
        sendJson(res, 409, { error: "Seu clube nao tem caixa para essa oferta." });
        return;
      }

      sellerTeam.squad.splice(playerIndex, 1);
      buyerTeam.squad.push({
        ...player,
        salary,
        id: `${buyerTeam.id}-${Date.now().toString(36)}`,
        number: 30 + (buyerTeam.squad.length % 40),
        loanedFromTeamId: loan ? sellerTeam.id : "",
        loanOriginalId: loan ? player.id : "",
        loanUntilRound: loan ? room.fixtures.length + 1 : 0
      });
      ensureTeamSquadDepth(sellerTeam);
      ensureTeamSquadDepth(buyerTeam);
      buyerTeam.budget = Math.max(0, Number((buyerTeam.budget - amount / 1000).toFixed(2)));
      sellerTeam.budget = Number((sellerTeam.budget + amount / 1000).toFixed(2));
      manager.lineup = normalizeLineup(manager, manager.lineup);
      const transferMessage = loan
        ? `${buyerTeam.name} pegou ${player.name} por emprestimo do ${sellerTeam.name} por ${amount} mil e salario de ${salary} mil.`
        : `${buyerTeam.name} comprou ${player.name} do ${sellerTeam.name} por ${amount} mil e salario de ${salary} mil.`;
      pushLog(room, transferMessage);
      notifyHumans(room, "transfer", "Transferencia confirmada", transferMessage, {
        teamIds: [buyerTeam.id, sellerTeam.id],
        priority: "normal"
      });
      changed = true;
    } else {
      sendJson(res, 404, { error: "Rota nao encontrada." });
      return;
    }

    changed = tickRoom(room) || changed;
    if (changed) {
      await saveRoom(room, { manual: parts[3] === "save" });
      resetLivePauseTickAfterPersistence(room);
    }
    sendJson(res, 200, { managerId, room: publicRoom(room, managerId) });
    return;
  }

  sendJson(res, 404, { error: "Rota nao encontrada." });
}

async function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") {
    pathname = "/index.html";
  }

  const resolved = normalize(join(publicDir, pathname));
  if (!resolved.startsWith(publicDir)) {
    res.logContentType = "text/plain; charset=utf-8";
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  const ext = extname(resolved);
  const stream = createReadStream(resolved);

  stream.on("error", () => {
    const fallback = createReadStream(join(publicDir, "index.html"));
    res.logContentType = contentTypes[".html"];
    res.writeHead(200, { "content-type": contentTypes[".html"] });
    fallback.pipe(res);
  });

  stream.on("open", () => {
    res.logContentType = contentTypes[ext] || "application/octet-stream";
    res.writeHead(200, {
      "content-type": contentTypes[ext] || "application/octet-stream",
      "cache-control": "no-store"
    });
  });

  stream.pipe(res);
}

function newManager(id, managerName, now, options = {}) {
  return {
    id,
    managerName,
    coachName: "",
    teamId: "",
    joinedAt: new Date(now).toISOString(),
    lastSeen: now,
    online: true,
    isBot: Boolean(options.isBot),
    careerStatus: options.isBot ? "employed" : "setup",
    previousTeamId: "",
    seasonGoal: "",
    competitionGoals: {},
    reputation: Number(options.reputation || 50),
    badRun: 0,
    dismissedCount: 0,
    boardConfidence: initialBoardConfidence({ reputation: Number(options.reputation || 50) }),
    fanConfidence: initialFanConfidence({ reputation: Number(options.reputation || 50) }),
    lastConfidenceMatchKey: "",
    firedAt: "",
    dismissalReason: "",
    jobHistory: [],
    notifications: [],
    nextOfferRound: 0,
    lastOfferRound: 0,
    awaitingUnemployedContinue: false,
    ready: false,
    marketReady: false,
    acknowledgedResults: false,
    lineup: [],
    matchStartingLineup: [],
    matchMinutes: {},
    substitutionsUsed: 0,
    substitutionWindowsUsed: 0,
    tacticalPauseRemainingMs: 0,
    livePauseReady: false,
    livePauseEditing: false,
    livePauseWindowCounted: false,
    matchBench: [],
    substitutedOutIds: [],
    penaltyTakerId: "",
    adjustReady: false,
    halftimePlan: null,
    plan: null
  };
}

function makeSquad(team, teamIndex) {
  const base = Math.round((team.attack + team.midfield + team.defense) / 3);
  const reference = referenceSquads[team.id];
  if (Array.isArray(reference) && reference.length) {
    const squad = reference.map((player, index) => ({
      id: `${team.id}-${player.number || index + 1}-${playerIdSlug(player.name)}`,
      number: Number(player.number || index + 1),
      name: player.name,
      position: player.position,
      age: Number(player.age || 24),
      quality: clamp(Number(player.quality || base), 0, 90),
      side: player.side || "",
      starter: Boolean(player.starter ?? index < 11),
      fitness: clamp(88 + ((index + teamIndex) % 10), 70, 99),
      morale: clamp(team.morale + ((index * 2) % 9) - 4, 45, 95),
      salary: Math.max(0, Math.round(Number(player.salary || 0))),
      traits: Array.isArray(player.traits) ? player.traits.slice(0, 3) : undefined,
      market: player.market && typeof player.market === "object" ? { ...player.market } : undefined,
      gamesInRow: 0,
      yellowCards: 0,
      suspendedRounds: 0,
      injuredRounds: 0
    }));
    return hydrateSquadPlayers(team, squad);
  }
  const names = realNamesByTeam[team.id] || [];
  const positions = realPositionsByTeam[team.id] || [];
  const squad = squadShape.map(([shapePosition, number], index) => {
    const position = positions[index] || shapePosition;
    const quality = clamp(base + ((index * 7 + teamIndex * 5) % 11) - 5, 0, 90);
    const age = 19 + ((index * 3 + teamIndex * 2) % 17);
    const fallbackFirst = firstNames[(index + teamIndex * 3) % firstNames.length];
    const fallbackLast = lastNames[(index * 2 + teamIndex) % lastNames.length];
    const name = names[index] || fallbackNameForPosition(position, index, teamIndex) || `${fallbackFirst} ${fallbackLast}`;
    return {
      id: `${team.id}-${number}`,
      number,
      name,
      position,
      age,
      quality,
      starter: index < 11,
      fitness: clamp(88 + ((index + teamIndex) % 10), 70, 99),
      morale: clamp(team.morale + ((index * 2) % 9) - 4, 45, 95),
      gamesInRow: 0,
      yellowCards: 0,
      suspendedRounds: 0,
      injuredRounds: 0
    };
  });
  return hydrateSquadPlayers(team, squad);
}

function playerIdSlug(name) {
  return playerNameKey(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "jogador";
}

function fallbackNameForPosition(position, index, teamIndex) {
  const pool = realNamesByPosition[position] || realNamePool;
  if (!pool.length) {
    return "";
  }
  return pool[(index + teamIndex * 2) % pool.length];
}

function playerNameKey(name) {
  return String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function normalizeText(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function hydrateSquadPlayers(team, squad = []) {
  const average = squad.length
    ? squad.reduce((total, player) => total + Number(player.quality || 60), 0) / squad.length
    : Math.round((Number(team?.attack || 60) + Number(team?.midfield || 60) + Number(team?.defense || 60)) / 3);
  const hydrated = squad.map((player, index) => ensurePlayerMetadata(team, player, index, average));
  team.squad = hydrated;
  enforceStarterWindow(team);
  return hydrated;
}

function ensurePlayerMetadata(team, player, index = 0, average = null) {
  if (!player) {
    return player;
  }
  const squadAverage = Number.isFinite(Number(average)) ? Number(average) : averageSquadQualityServer(team);
  player.quality = clamp(Math.round(Number(player.quality ?? 55)), 0, 99);
  player.starter = Boolean(player.starter);
  player.potentialStars = clamp(Math.round(Number(player.potentialStars || 0)), 0, 5);
  player.developmentYears = Math.max(0, Math.round(Number(player.developmentYears || 0)));
  player.traits = normalizePlayerTraits(player.traits, player.position, index);
  player.market = normalizePlayerMarket(player.market, player, team, index, squadAverage);
  return player;
}

function normalizePlayerTraits(traits, position, index = 0) {
  if (Array.isArray(traits) && traits.length >= 3) {
    return traits.slice(0, 3).map((trait) => String(trait || "").slice(0, 4));
  }
  const pools = {
    GOL: ["Ref", "Col", "Sai", "Pen"],
    ZAG: ["Des", "Mar", "Cab", "For"],
    LD: ["Mar", "Vel", "Cru", "Fis"],
    LE: ["Mar", "Vel", "Cru", "Fis"],
    VOL: ["Des", "Pas", "Fis", "Mar"],
    MC: ["Pas", "Vis", "Fin", "Rit"],
    MEI: ["Arm", "Pas", "Dri", "Vis"],
    PD: ["Vel", "Dri", "Fin", "Cru"],
    PE: ["Vel", "Dri", "Fin", "Cru"],
    ATA: ["Fin", "Cab", "Mov", "Pen"]
  };
  const pool = pools[position] || ["Tec", "Pas", "Fis", "Mov"];
  return [pool[0], pool[1], pool[(index % (pool.length - 2)) + 2]];
}

function stableRarityRoll(source, salt = "") {
  const key = `${salt}:${source?.id || ""}:${source?.name || ""}:${source?.position || ""}:${source?.age || ""}`;
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1_000_000) / 1_000_000;
}

function normalizePlayerMarket(market, player, team, index = 0, squadAverage = 60) {
  const existing = market && typeof market === "object" ? market : {};
  const quality = Number(player?.quality || 60);
  const age = Number(player?.age || 24);
  const organicTopWorld = quality >= 90 && age <= 29 && stableRarityRoll(player, "top-world") < 0.002;
  const organicStar = quality >= 82 && age <= 32 && stableRarityRoll(player, "star") < 0.012;
  const topWorld = Boolean(existing.topWorld === true || organicTopWorld);
  const star = Boolean(existing.star === true || topWorld || organicStar);
  const listed = Boolean(existing.listed ?? (!star && (age >= 33 || quality <= squadAverage - 5 || index >= 18)));
  const loan = Boolean(existing.loan ?? (!topWorld && (age <= 22 || index >= 16) && quality <= squadAverage + 4));
  return {
    listed,
    star,
    topWorld,
    loan
  };
}

function playerMarketValue(player) {
  const quality = Number(player?.quality || 55);
  const age = Number(player?.age || 24);
  const ageFactor = age <= 21 ? 1.25 : age <= 25 ? 1.15 : age <= 30 ? 1 : age <= 33 ? 0.82 : 0.55;
  const positionFactor = ["ATA", "PD", "PE", "MEI"].includes(player?.position) ? 1.08 : player?.position === "GOL" ? 0.88 : 1;
  const market = player?.market || {};
  const profileFactor = (market.topWorld ? 1.45 : market.star ? 1.22 : 1) * (market.listed ? 0.9 : 1);
  return Math.max(80, Math.round(((quality - 48) ** 2) * 5.2 * ageFactor * positionFactor * profileFactor));
}

function playerMonthlySalary(player) {
  if (Number(player?.salary || 0) > 0) {
    return Math.round(Number(player.salary));
  }
  const quality = Number(player?.quality || 55);
  const age = Number(player?.age || 24);
  const ageFactor = age <= 21 ? 0.82 : age >= 34 ? 0.76 : age >= 29 ? 1.05 : 1;
  const market = player?.market || {};
  const profileFactor = market.topWorld ? 1.38 : market.star ? 1.18 : 1;
  return Math.max(12, Math.round((((quality - 45) ** 2) / 15 + 10) * ageFactor * profileFactor));
}

function randomYouthPotentialStars(team) {
  const strength = configuredStrengthFromTeam(team);
  const boost = clampNumber((strength - 16) * 0.0014, -0.01, 0.014);
  const five = clampNumber(0.004 + boost, 0.001, 0.012);
  const four = five + clampNumber(0.028 + boost * 1.4, 0.012, 0.052);
  const three = four + clampNumber(0.13 + boost * 2, 0.08, 0.18);
  const two = three + 0.34;
  const roll = Math.random();
  if (roll < five) return 5;
  if (roll < four) return 4;
  if (roll < three) return 3;
  if (roll < two) return 2;
  return 1;
}

function youthPotentialLabel(stars) {
  const value = clamp(Math.round(Number(stars || 1)), 1, 5);
  return `${value} estrela${value === 1 ? "" : "s"}`;
}

function youthStatusFromStars(stars) {
  const value = clamp(Math.round(Number(stars || 1)), 1, 5);
  if (value === 5) return "Promessa rara";
  if (value === 4) return "Grande potencial";
  if (value === 3) return "Boa promessa";
  if (value === 2) return "Observacao";
  return "Precisa evoluir";
}

function youthQualityBounds(team, stars = 1, age = 16) {
  const range = playerQualityRangeFromStrength(configuredStrengthFromTeam(team));
  const min = Math.max(1, range.min - 44);
  const max = Math.max(min + 2, range.min - (stars >= 5 ? 12 : stars >= 4 ? 15 : 18));
  const base = range.min - 34 + stars * 4 + Math.max(0, age - 16) * 2;
  return { min, max, base };
}

function makeYouthPlayer(team, seasonYear = 2026, index = 0, options = {}) {
  const stars = clamp(Math.round(Number(options.potentialStars || randomYouthPotentialStars(team))), 1, 5);
  const position = normalizeEditablePosition(options.position || squadShape[(index + Math.floor(Math.random() * squadShape.length)) % squadShape.length]?.[0] || "MC");
  const age = clamp(Math.round(Number(options.age || 16 + Math.floor(Math.random() * 3))), 15, 20);
  const bounds = youthQualityBounds(team, stars, age);
  const quality = clamp(Math.round(bounds.base + Math.floor(Math.random() * 7) - 3), bounds.min, bounds.max);
  const potentialLimit = Math.max(quality + 4, stars >= 5 ? 96 : stars >= 4 ? 88 : stars >= 3 ? 78 : stars >= 2 ? 66 : 54);
  const potential = clamp(quality + 6 + stars * 7 + Math.floor(Math.random() * 8), quality + 4, potentialLimit);
  const seed = team.squad.length + index + Number(seasonYear || 2026);
  const name = options.name || `${firstNames[(seed + Math.floor(Math.random() * firstNames.length)) % firstNames.length]} ${lastNames[(seed * 3 + index) % lastNames.length]}`;
  return normalizeYouthPlayer(team, {
    id: `${team.id}-youth-${seasonYear}-${Date.now().toString(36)}-${index}-${Math.floor(Math.random() * 9999).toString(36)}`,
    number: 60 + index,
    name,
    position,
    age,
    quality,
    potential,
    potentialStars: stars,
    developmentYears: 0,
    status: youthStatusFromStars(stars),
    market: {
      listed: false,
      loan: false,
      star: false,
      topWorld: false
    }
  }, index, seasonYear);
}

function normalizeYouthPlayer(team, player, index = 0, seasonYear = 2026) {
  const stars = clamp(Math.round(Number(player?.potentialStars || 1)), 1, 5);
  const quality = clamp(Math.round(Number(player?.quality || 8)), 0, 89);
  const market = player?.market && typeof player.market === "object" ? player.market : {};
  return {
    id: String(player?.id || `${team.id}-youth-${seasonYear}-${index}`),
    number: clamp(Math.round(Number(player?.number || 60 + index)), 1, 99),
    name: cleanName(player?.name || `Junior ${index + 1}`),
    position: normalizeEditablePosition(player?.position || "MC"),
    age: clamp(Math.round(Number(player?.age || 16)), 15, 22),
    quality,
    potential: clamp(Math.round(Number(player?.potential || quality + 12)), quality + 1, 99),
    potentialStars: stars,
    developmentYears: Math.max(0, Math.round(Number(player?.developmentYears || 0))),
    status: player?.status || youthStatusFromStars(stars),
    academy: true,
    traits: normalizePlayerTraits(player?.traits, player?.position || "MC", index),
    market: {
      listed: false,
      loan: false,
      star: Boolean(market.star),
      topWorld: Boolean(market.topWorld)
    }
  };
}

function ensureYouthAcademyForTeam(team, seasonYear = 2026, target = 10) {
  if (!team) {
    return [];
  }
  const current = Array.isArray(team.youthAcademy) ? team.youthAcademy : [];
  team.youthAcademy = current
    .map((player, index) => normalizeYouthPlayer(team, player, index, seasonYear))
    .filter((player) => Number(player.age || 16) <= 21)
    .slice(0, 16);
  while (team.youthAcademy.length < target) {
    team.youthAcademy.push(makeYouthPlayer(team, seasonYear, team.youthAcademy.length));
  }
  return team.youthAcademy;
}

function evolveYouthAcademy(team, seasonYear = 2026) {
  const academy = ensureYouthAcademyForTeam(team, seasonYear, 10);
  team.youthAcademy = academy
    .map((player, index) => {
      const stars = clamp(Math.round(Number(player.potentialStars || 1)), 1, 5);
      player.age = Number(player.age || 16) + 1;
      player.developmentYears = Number(player.developmentYears || 0) + 1;
      const earlyBoost = Math.max(0, 3 - Number(player.developmentYears || 0));
      const chance = clampNumber(0.08 + stars * 0.12 + earlyBoost * 0.08, 0.14, 0.92);
      let gain = 0;
      if (player.age <= 21 && Math.random() < chance) {
        gain = 1;
        if (stars >= 3 && Math.random() < 0.24) gain += 1;
        if (stars >= 4 && earlyBoost > 0 && Math.random() < 0.16) gain += 1;
        if (stars === 5 && earlyBoost > 0 && Math.random() < 0.10) gain += 1;
      }
      player.quality = clamp(Number(player.quality || 0) + gain, 0, Math.min(99, Number(player.potential || 99)));
      player.status = youthStatusFromStars(stars);
      player.market = player.market || { listed: false, loan: false };
      const starChance = stars === 5 ? 0.008 : stars === 4 ? 0.002 : 0;
      if (!player.market.star && Number(player.quality || 0) >= 68 && Math.random() < starChance) {
        player.market.star = true;
        player.status = "Estrela da base";
      }
      if (!player.market.topWorld && stars === 5 && Number(player.quality || 0) >= 84 && Math.random() < 0.0008) {
        player.market.topWorld = true;
        player.market.star = true;
        player.status = "Top mundial da base";
      }
      return normalizeYouthPlayer(team, player, index, seasonYear);
    })
    .filter((player) => Number(player.age || 16) <= 21)
    .slice(0, 16);
  while (team.youthAcademy.length < 10) {
    team.youthAcademy.push(makeYouthPlayer(team, seasonYear, team.youthAcademy.length));
  }
  return team.youthAcademy;
}

function promoteYouthPlayer(team, youthId, seasonYear = 2026) {
  const academy = ensureYouthAcademyForTeam(team, seasonYear, 10);
  const index = academy.findIndex((player) => player.id === youthId);
  if (index < 0) {
    return null;
  }
  const youth = academy.splice(index, 1)[0];
  const player = {
    ...youth,
    id: `${team.id}-pro-${Date.now().toString(36)}-${playerIdSlug(youth.name)}`,
    number: nextSquadNumber(team),
    starter: false,
    academy: false,
    fitness: 96,
    morale: 72,
    salary: Math.max(0, Math.round(playerMonthlySalary({ ...youth, salary: 0 }) * 0.55)),
    gamesInRow: 0,
    yellowCards: 0,
    suspendedRounds: 0,
    injuredRounds: 0,
    market: {
      listed: false,
      loan: true,
      star: Boolean(youth.market?.star),
      topWorld: Boolean(youth.market?.topWorld)
    }
  };
  delete player.status;
  team.squad.push(ensurePlayerMetadata(team, player, team.squad.length, averageSquadQualityServer(team)));
  ensureYouthAcademyForTeam(team, seasonYear, 10);
  enforceStarterWindow(team);
  refreshCalculatedTeamStrength(team);
  return player;
}

function teamPayroll(team) {
  return (team?.squad || []).reduce((total, player) => total + playerMonthlySalary(player), 0);
}

function averageSquadQualityServer(team) {
  const squad = team?.squad || [];
  if (!squad.length) {
    return Math.round((Number(team?.attack || 60) + Number(team?.midfield || 60) + Number(team?.defense || 60)) / 3);
  }
  return squad.reduce((total, player) => total + Number(player.quality || 60), 0) / squad.length;
}

function teamFormValue(row) {
  if (!row?.form?.length) {
    return 0;
  }
  return row.form.slice(-5).reduce((total, item) => total + (item === "V" ? 3 : item === "E" ? 1 : -1), 0);
}

function teamPrestige(team, row = null) {
  const divisionBonus = { A: 18, B: 10, C: 5, D: 0 }[team?.division || "A"] ?? 0;
  const strength = (Number(team?.attack || 60) + Number(team?.midfield || 60) + Number(team?.defense || 60)) / 3;
  const crowd = Math.min(12, Number(team?.capacity || 12000) / 5500);
  return strength + divisionBonus + crowd + Number(team?.financialPower || 1) * 0.4 + teamFormValue(row);
}

function evaluateTransferOffer(room, buyerTeam, sellerTeam, player, amount, salaryOffer, options = {}) {
  const value = playerMarketValue(player);
  const currentSalary = playerMonthlySalary(player);
  const buyerRow = room.standings?.[buyerTeam.id] || null;
  const sellerRow = room.standings?.[sellerTeam.id] || null;
  const buyerPrestige = teamPrestige(buyerTeam, buyerRow);
  const sellerPrestige = teamPrestige(sellerTeam, sellerRow);
  const prestigeDiff = buyerPrestige - sellerPrestige;
  const sameDivision = (buyerTeam.division || "A") === (sellerTeam.division || "A");
  const sellerAverage = averageSquadQualityServer(sellerTeam);
  const positionDepth = sellerTeam.squad.filter((item) => item.position === player.position && isPlayerAvailable(item)).length;
  const qualityRank = [...sellerTeam.squad].sort((a, b) => Number(b.quality || 0) - Number(a.quality || 0)).findIndex((item) => item.id === player.id) + 1;
  const keyPlayer = qualityRank > 0 && qualityRank <= 4 || Number(player.quality || 0) >= sellerAverage + 4 || positionDepth <= 2;
  const sellerNeedsCash = Number(sellerTeam.budget || 0) < STARTING_CASH_MILLIONS * 0.65;
  const market = player.market || {};

  if (options.loan) {
    if (!market.loan && (keyPlayer || market.star || market.topWorld)) {
      return {
        accepted: false,
        error: `${sellerTeam.shortName} nao aceita emprestar ${player.name} neste momento.`
      };
    }
    const loanFee = Math.ceil(value * (market.loan ? 0.16 : 0.28) * (sameDivision ? 1.12 : 1));
    if (amount < loanFee) {
      return {
        accepted: false,
        error: `${sellerTeam.shortName} aceita conversar por emprestimo a partir de ${loanFee} mil.`
      };
    }
    const desiredLoanSalary = Math.ceil(currentSalary * (market.loan ? 0.82 : 1));
    if (salaryOffer < desiredLoanSalary) {
      return {
        accepted: false,
        error: `${player.name} quer pelo menos ${desiredLoanSalary} mil de salario no emprestimo.`
      };
    }
    return { accepted: true, askingPrice: loanFee, desiredSalary: desiredLoanSalary, loan: true };
  }

  let multiplier = 1.05;
  if (market.listed) multiplier -= 0.22;
  if (market.star) multiplier += 0.18;
  if (market.topWorld) multiplier += 0.35;
  if (keyPlayer) multiplier += 0.42;
  if (positionDepth <= 2) multiplier += 0.28;
  if (sameDivision) multiplier += 0.1;
  if (prestigeDiff > 18) multiplier -= 0.2;
  if (prestigeDiff < -12) multiplier += 0.26;
  if (sellerNeedsCash) multiplier -= 0.16;
  if (teamFormValue(sellerRow) < -2) multiplier -= 0.08;
  multiplier = clampNumber(multiplier, 0.78, 2.35);

  const askingPrice = Math.ceil(value * multiplier);
  const hardLocked = keyPlayer && prestigeDiff < 8 && !sellerNeedsCash;
  if (hardLocked && amount < Math.ceil(askingPrice * 1.25)) {
    return {
      accepted: false,
      error: `${sellerTeam.shortName} nao quer vender ${player.name}. Para abrir conversa, teria que passar de ${Math.ceil(askingPrice * 1.25)} mil.`
    };
  }
  if (amount < askingPrice) {
    return {
      accepted: false,
      error: `${sellerTeam.shortName} recusou ${amount || 0} mil por ${player.name}. A pedida agora e ${askingPrice} mil.`
    };
  }

  const desiredSalary = Math.ceil(currentSalary * clampNumber(1.08 + Math.max(0, -prestigeDiff) / 95 + (keyPlayer ? 0.12 : 0) - Math.max(0, prestigeDiff) / 180, 0.9, 1.85));
  if (salaryOffer < desiredSalary) {
    return {
      accepted: false,
      error: `${player.name} recusou o salario. Ele quer pelo menos ${desiredSalary} mil para negociar.`
    };
  }

  const futurePayroll = teamPayroll(buyerTeam) + salaryOffer;
  if (futurePayroll > (Number(buyerTeam.budget || 0) * 1000 + 1800)) {
    return {
      accepted: false,
      error: `A diretoria bloqueou: folha salarial projetada de ${Math.round(futurePayroll)} mil esta pesada para o caixa atual.`
    };
  }

  const salaryGain = salaryOffer / Math.max(1, currentSalary);
  const chance = clampNumber(0.48 + prestigeDiff / 120 + (salaryGain - 1) * 0.28 + (teamFormValue(buyerRow) - teamFormValue(sellerRow)) / 40 + (market.listed ? 0.16 : 0) - (market.topWorld ? 0.14 : market.star ? 0.08 : 0), 0.18, 0.93);
  if (Math.random() > chance) {
    return {
      accepted: false,
      error: `${player.name} ouviu a proposta, mas preferiu ficar no ${sellerTeam.shortName} neste momento.`
    };
  }

  return { accepted: true, askingPrice, desiredSalary };
}

function beginPhase(room, phase) {
  const now = Date.now();
  const duration = phaseDuration(room, phase);
  const activeManagerIds = currentFixtureManagerIds(room);
  room.phase = phase;
  room.phaseStartedAt = now;
  room.phaseEndsAt = duration > 0 ? now + duration * 1000 : null;
  room.pausedAt = null;
  room.updatedAt = new Date(now).toISOString();

  if (phase === "setup") {
    for (const manager of humanManagers(room)) {
      manager.ready = false;
    }
  }

  if (phase === "planning") {
    for (const manager of room.managers) {
      const employed = Boolean(manager.teamId);
      const activeInFixture = activeManagerIds.has(manager.id);
      manager.ready = Boolean(manager.isBot || !employed || !activeInFixture);
      manager.lineup = employed ? normalizeLineup(manager, manager.lineup) : [];
      manager.penaltyTakerId = employed ? normalizePenaltyTaker(manager, manager.penaltyTakerId) : "";
      manager.plan = manager.isBot && employed ? aiPlan(manager, room) : null;
      manager.adjustReady = false;
      manager.halftimePlan = null;
    }
  }

  if (phase === "market") {
    for (const manager of room.managers) {
      manager.marketReady = Boolean(manager.isBot || !manager.teamId);
    }
  }

  if (phase === "halftime") {
    for (const manager of room.managers) {
      const employed = Boolean(manager.teamId);
      const activeInFixture = activeManagerIds.has(manager.id);
      manager.adjustReady = Boolean(manager.isBot || !employed || !activeInFixture);
      manager.halftimePlan = manager.isBot && employed ? aiPlan(manager, room) : null;
    }
  }

  if (phase === "results") {
    for (const manager of room.managers) {
      const activeInFixture = activeManagerIds.has(manager.id);
      manager.acknowledgedResults = Boolean(manager.isBot || !manager.teamId || !activeInFixture);
    }
  }
}

function currentFixtureManagerIds(room) {
  const fixture = room.fixtures?.[Number(room.currentRound || 1) - 1] || null;
  const ids = new Set();
  for (const match of fixture?.matches || []) {
    if (match.homeManagerId) ids.add(match.homeManagerId);
    if (match.awayManagerId) ids.add(match.awayManagerId);
  }
  return ids;
}

function tickRoom(room) {
  const now = Date.now();
  let changed = refreshOnline(room, now);

  if (room.settings?.requireSameManagers !== "no" && room.requiredManagerIds.length > 0 && room.phase !== "finished" && room.phase !== "seasonSummary") {
    const missing = missingManagers(room);
    if (missing.length > 0) {
      if (!room.pausedAt) {
        room.pausedAt = now;
        pushLog(room, "Partida pausada aguardando todos os jogadores originais.");
        changed = true;
      }
      return changed;
    }

    if (room.pausedAt) {
      const pauseMs = now - room.pausedAt;
      if (room.phaseStartedAt) {
        room.phaseStartedAt += pauseMs;
      }
      if (room.phaseEndsAt) {
        room.phaseEndsAt += pauseMs;
      }
      room.pausedAt = null;
      pushLog(room, "Todos voltaram. A partida foi retomada.");
      changed = true;
    }
  }

  if (!room.phaseEndsAt || now < room.phaseEndsAt || room.phase === "finished" || room.phase === "lobby") {
    if (room.phase === "live" && room.livePausedAt) {
      changed = tickLivePause(room, now) || changed;
    }
    return changed;
  }

  if (room.phase === "live" && room.livePausedAt) {
    changed = tickLivePause(room, now) || changed;
    return changed;
  }

  if (room.phase === "setup") {
    completeSetup(room);
    changed = true;
  } else if (room.phase === "planning") {
    for (const manager of room.managers) {
      if (!manager.ready) {
        manager.plan = manager.teamId ? defaultPlan() : null;
        manager.lineup = manager.teamId ? normalizeLineup(manager, manager.lineup) : [];
        manager.ready = true;
      }
    }
    beginLiveRound(room);
    changed = true;
  } else if (room.phase === "market") {
    closeTransferWindow(room);
    changed = true;
  } else if (room.phase === "halftime") {
    for (const manager of room.managers) {
      if (!manager.adjustReady) {
        manager.halftimePlan = null;
        manager.adjustReady = true;
      }
    }
    beginSecondHalf(room);
    changed = true;
  } else if (room.phase === "live") {
    if (Number(room.liveHalf || 1) === 1) {
      beginHalftime(room);
    } else {
      finalizeLiveRound(room);
      beginPhase(room, "results");
      if (allManagers(room, (manager) => manager.acknowledgedResults)) {
        advanceAfterResults(room);
      }
    }
    changed = true;
  } else if (room.phase === "results") {
    advanceAfterResults(room);
    changed = true;
  }

  return changed;
}

function completeSetup(room) {
  const used = new Set(room.managers.map((manager) => manager.teamId).filter(Boolean));
  for (const manager of humanManagers(room)) {
    if (!manager.teamId) {
      const fallback = teams.find((team) => !team.stateOnly && !used.has(team.id));
      manager.teamId = fallback?.id || teams[0].id;
      used.add(manager.teamId);
      pushLog(room, `${manager.managerName} recebeu ${teamById.get(manager.teamId).name} automaticamente.`);
    }
    if (!manager.coachName) {
      manager.coachName = manager.managerName;
    }
    const team = teamById.get(manager.teamId);
    manager.seasonGoal = normalizeSeasonGoal(manager.seasonGoal, team);
    manager.competitionGoals = normalizeCompetitionGoals(room, manager, team, manager.competitionGoals);
    if (!manager.confidenceInitialized) {
      manager.boardConfidence = initialBoardConfidence(manager, team, manager.seasonGoal, room);
      manager.fanConfidence = initialFanConfidence(manager, team, manager.seasonGoal, room);
      manager.confidenceInitialized = true;
    }
    manager.ready = true;
    manager.careerStatus = "employed";
    manager.previousTeamId = "";
    manager.lineup = normalizeLineup(manager, manager.lineup);
  }

  ensureDivisionOpponents(room, used);

  room.fixtures = generateDivisionFixtures(room);
  room.standings = createStandings(room.managers);
  room.results = [];
  room.currentRound = 1;
  room.completedTransferWindowRounds = [];
  pushLog(room, `Calendario gerado com ${room.fixtures.length} rodadas.`);
  openCurrentRound(room);
}

function beginHalftime(room) {
  beginPhase(room, "halftime");
  pushLog(room, `Rodada ${room.currentRound}: intervalo aberto apos o primeiro tempo.`);
  if (phaseDuration(room, "halftime") === 0 || allActiveFixtureHumansReady(room, (manager) => manager.adjustReady)) {
    beginSecondHalf(room);
  }
}

function beginLiveRound(room) {
  const fixture = room.fixtures[room.currentRound - 1];
  if (!fixture) {
    advanceAfterResults(room);
    return;
  }

  prepareTeamsForRound(room);
  syncFixtureManagers(room, fixture);
  for (const managerId of currentFixtureManagerIds(room)) {
    const manager = room.managers.find((item) => item.id === managerId);
    if (manager?.teamId) {
      prepareMatchRoster(manager, room);
    }
  }
  room.liveRound = buildLiveRound(room, fixture);
  room.liveHalf = 1;
  room.livePausedAt = 0;
  room.livePauseManagerId = "";
  room.livePauseMatchIndex = -1;
  room.livePauseLastTickAt = 0;
  beginPhase(room, "live");
  room.phaseEndsAt = Date.now() + liveHalfDuration(room) * 1000;
  pushLog(room, `Rodada ${room.currentRound}: primeiro tempo comecou.`);
}

function beginSecondHalf(room) {
  if (!room.liveRound) {
    beginLiveRound(room);
    return;
  }
  room.liveHalf = 2;
  room.livePausedAt = 0;
  room.livePauseManagerId = "";
  room.livePauseMatchIndex = -1;
  room.livePauseLastTickAt = 0;
  beginPhase(room, "live");
  room.phaseEndsAt = Date.now() + liveHalfDuration(room) * 1000;
  pushLog(room, `Rodada ${room.currentRound}: segundo tempo comecou.`);
}

function liveHalfDuration(room) {
  return Math.max(1, Math.ceil(phaseDuration(room, "live") / 2));
}

function buildLiveRound(room, fixture) {
  const firstHalfAdded = 0;
  const secondHalfAdded = 2 + Math.floor(Math.random() * 6);
  const firstMatch = fixture.matches?.[0] || {};
  const family = competitionFamilyForMatch({ ...firstMatch, competitionId: fixture.competitionId || firstMatch.competitionId });
  return {
    round: room.currentRound,
    competitionId: fixture.competitionId || firstMatch.competitionId || "",
    competitionName: fixture.competitionName || competitionNameForMatch(firstMatch),
    familyId: fixture.familyId || family.familyId,
    familyName: fixture.familyName || family.familyName,
    competitionRound: fixture.competitionRound || room.currentRound,
    stage: fixture.stage || firstMatch.stage || "",
    groupId: fixture.groupId || firstMatch.groupId || "",
    createdAt: new Date().toISOString(),
    durationSeconds: phaseDuration(room, "live"),
    firstHalfAdded,
    secondHalfAdded,
    finalized: false,
    matches: fixture.matches.map((match, index) => {
      const homeManager = room.managers.find((manager) => manager.id === match.homeManagerId);
      const awayManager = room.managers.find((manager) => manager.id === match.awayManagerId);
      const homeTeam = teamById.get(match.homeTeamId);
      const awayTeam = teamById.get(match.awayTeamId);
      const division = matchDisplayDivision(match, fixture, homeTeam);
      return {
        ...simulateMatchTimeline(homeTeam, awayTeam, homeManager, awayManager, index, division, firstHalfAdded, secondHalfAdded, phaseDuration(room, "live")),
        competitionId: match.competitionId || fixture.competitionId || "",
        competitionName: match.competitionName || fixture.competitionName || "",
        familyId: match.familyId || fixture.familyId || family.familyId,
        familyName: match.familyName || fixture.familyName || family.familyName,
        competitionRound: fixture.competitionRound || room.currentRound,
        stage: match.stage || "",
        groupId: match.groupId || "",
        knockoutTieId: match.knockoutTieId || "",
        stateLevel: match.stateLevel || stateLevelFromCompetitionId(match.competitionId || fixture.competitionId),
        stateUf: match.stateUf || stateUfFromCompetitionId(match.competitionId || fixture.competitionId)
      };
    })
  };
}

function finalizeLiveRound(room) {
  if (!room.liveRound || room.liveRound.finalized) {
    return;
  }

  const fixture = room.fixtures[room.currentRound - 1];
  if (!fixture) {
    return;
  }

  const summaries = [];
  decrementAbsencesAfterRound(room);
  for (const liveMatch of room.liveRound.matches) {
    const match = fixture.matches[liveMatch.matchIndex];
    match.homeGoals = liveMatch.homeGoals;
    match.awayGoals = liveMatch.awayGoals;
    match.report = liveMatch.report;
    match.events = liveMatch.events;
    if (shouldUpdateSeasonStandings(match)) {
      updateTable(room.standings, match);
    }
    applyMatchConsequences(room, match, liveMatch);
    applyMatchFinance(room, match);
    summaries.push(`${liveMatch.homeTeamName} ${match.homeGoals} x ${match.awayGoals} ${liveMatch.awayTeamName}`);
  }

  room.results.push({
    round: room.currentRound,
    competitionId: fixture.competitionId || fixture.matches[0]?.competitionId || "",
    competitionName: fixture.competitionName || competitionNameForMatch(fixture.matches[0] || {}),
    familyId: fixture.familyId || competitionFamilyForMatch({ ...fixture.matches[0], competitionId: fixture.competitionId || fixture.matches[0]?.competitionId }).familyId,
    familyName: fixture.familyName || competitionFamilyForMatch({ ...fixture.matches[0], competitionId: fixture.competitionId || fixture.matches[0]?.competitionId }).familyName,
    competitionRound: fixture.competitionRound || room.currentRound,
    stage: fixture.stage || fixture.matches[0]?.stage || "",
    groupId: fixture.groupId || fixture.matches[0]?.groupId || "",
    playedAt: new Date().toISOString(),
    matches: fixture.matches.map((match) => ({ ...match }))
  });
  room.liveRound.finalized = true;
  evaluateCareers(room);
  pushLog(room, `Rodada ${room.currentRound}: ${summaries.join("; ")}.`);
}

function applyMatchFinance(room, match) {
  if (match.financeApplied) {
    return;
  }
  const homeTeam = teamById.get(match.homeTeamId);
  const awayTeam = teamById.get(match.awayTeamId);
  if (!homeTeam || !awayTeam) {
    return;
  }

  const homeRow = room.standings?.[homeTeam.id] || null;
  const awayRow = room.standings?.[awayTeam.id] || null;
  const homePrestige = teamPrestige(homeTeam, homeRow);
  const awayPrestige = teamPrestige(awayTeam, awayRow);
  const fanConfidence = managerFanConfidence(currentTeamManager(room, homeTeam.id), homeTeam);
  const importance = matchAttendanceImportance(room, match, homeTeam, awayTeam);
  const demand = clampNumber(
    0.2
      + (homePrestige + awayPrestige - 90) / 210
      + fanConfidence / 360
      + importance,
    0.18,
    0.98
  );
  const crowd = Math.round(Number(homeTeam.capacity || 12000) * demand);
  const ticketPrice = Number(homeTeam.ticketPrice || defaultTicketPrice(homeTeam));
  const grossMillions = crowd * ticketPrice / 1_000_000;
  const netRevenue = Number((grossMillions * 0.42).toFixed(2));
  const homePayroll = Number((teamPayroll(homeTeam) / 1000 * ROUND_PAYROLL_FRACTION).toFixed(2));
  const awayPayroll = Number((teamPayroll(awayTeam) / 1000 * ROUND_PAYROLL_FRACTION).toFixed(2));

  homeTeam.budget = Number(Math.max(0, homeTeam.budget + netRevenue - homePayroll).toFixed(2));
  awayTeam.budget = Number(Math.max(0, awayTeam.budget - awayPayroll).toFixed(2));
  match.crowd = crowd;
  match.revenue = `${Math.round(netRevenue * 1000)} mil`;
  match.revenueAmount = netRevenue;
  match.attendanceDemand = Number(demand.toFixed(3));
  match.importanceFactor = Number(importance.toFixed(3));
  match.financeApplied = true;
}

function managerFanConfidence(manager, team = null) {
  if (manager && Number.isFinite(Number(manager.fanConfidence))) {
    return clampNumber(Number(manager.fanConfidence), 0, 100);
  }
  return clampNumber(((Number(team?.morale || 70) + Number(team?.attack || 70)) / 2), 0, 100);
}

function managerBoardConfidence(manager, team = null) {
  if (manager && Number.isFinite(Number(manager.boardConfidence))) {
    return clampNumber(Number(manager.boardConfidence), 0, 100);
  }
  return clampNumber(((Number(team?.morale || 70) + Number(team?.defense || 70)) / 2), 0, 100);
}

function matchAttendanceImportance(room, match, homeTeam, awayTeam) {
  let importance = 0;
  const stage = String(match.stage || "").toLowerCase();
  const competitionId = String(match.competitionId || "").toLowerCase();
  const fixtureProgress = room.fixtures?.length ? Number(room.currentRound || 1) / room.fixtures.length : 0;
  if (stage.includes("final")) importance += 0.24;
  else if (stage.includes("sf") || stage.includes("semi")) importance += 0.17;
  else if (stage.includes("qf") || stage.includes("r16") || stage.includes("mata")) importance += 0.11;
  if (competitionId.includes("copa") || competitionId.includes("libertadores") || competitionId.includes("sulamericana")) {
    importance += 0.07;
  }
  if (fixtureProgress > 0.88) importance += 0.11;
  else if (fixtureProgress > 0.72) importance += 0.06;
  if (isTitleOrRelegationMatch(room, homeTeam?.id)) importance += 0.08;
  if (isTitleOrRelegationMatch(room, awayTeam?.id)) importance += 0.04;
  if (homeTeam?.city && awayTeam?.city && normalizeText(homeTeam.city) === normalizeText(awayTeam.city)) {
    importance += 0.05;
  }
  const awayPrestigeEdge = teamPrestige(awayTeam, room.standings?.[awayTeam?.id]) - teamPrestige(homeTeam, room.standings?.[homeTeam?.id]);
  if (awayPrestigeEdge > 14) importance += 0.04;
  return clampNumber(importance, 0, 0.36);
}

function isTitleOrRelegationMatch(room, teamId) {
  if (!teamId) {
    return false;
  }
  const team = teamById.get(teamId);
  const rows = sortedStandings(room).filter((row) => (row.team?.division || "A") === (team?.division || "A"));
  const index = rows.findIndex((row) => row.teamId === teamId);
  const row = rows[index];
  if (!row || Number(row.played || 0) < 8) {
    return false;
  }
  return index <= 3 || index >= Math.max(0, rows.length - 4);
}

function shouldUpdateSeasonStandings(match = {}) {
  return new Set(["serie-a-league", "serie-b-league", "serie-c-first", "serie-d-group"]).has(String(match.stage || ""));
}

function ensureDivisionOpponents(room, used) {
  const now = Date.now();
  const availableTeams = teams.filter((team) => !team.stateOnly && !used.has(team.id));
  while (availableTeams.length) {
    const team = availableTeams.shift();
    const botNumber = room.managers.filter((manager) => manager.isBot).length;
    const bot = newManager(makeId("bot"), `Tecnico Rival ${botNumber + 1}`, now, { isBot: true });
    bot.coachName = aiCoachNames[botNumber % aiCoachNames.length];
  bot.teamId = team.id;
  bot.lineup = defaultLineup(team.id);
  bot.penaltyTakerId = normalizePenaltyTaker(bot, "");
  bot.plan = aiPlan(bot, room);
    bot.ready = true;
    bot.acknowledgedResults = true;
    room.managers.push(bot);
    used.add(team.id);
    pushLog(room, `${bot.coachName} assumiu ${team.name} como adversario local.`);
  }
}

function currentTeamManager(room, teamId) {
  return room.managers.find((manager) => manager.teamId === teamId) || null;
}

const seasonGoalDefinitions = {
  champion: { label: "Ser campeao", ambition: 5, expectedPosition: 1, minimumPpg: 2.02, pressure: 1.42, tolerance: 1 },
  title_fight: { label: "Brigar pelo titulo", ambition: 4, expectedPosition: 4, minimumPpg: 1.72, pressure: 1.25, tolerance: 2 },
  top_half: { label: "Parte de cima", ambition: 3, expectedPosition: 10, minimumPpg: 1.22, pressure: 1.05, tolerance: 4 },
  avoid_relegation: { label: "Evitar rebaixamento", ambition: 2, expectedPosition: 16, minimumPpg: 0.88, pressure: 0.88, tolerance: 6 },
  survive: { label: "Apenas permanecer", ambition: 1, expectedPosition: 18, minimumPpg: 0.72, pressure: 0.78, tolerance: 7 }
};

function defaultSeasonGoalForTeam(team = null) {
  if (!team?.id) {
    return "top_half";
  }
  const division = String(team.division || "A").toUpperCase();
  const expected = expectedTeamPosition(team.id);
  if (division === "A") {
    if (expected <= 4) return "title_fight";
    if (expected <= 9) return "top_half";
    if (expected <= 15) return "avoid_relegation";
    return "survive";
  }
  if (division === "B") {
    if (expected <= 4) return "title_fight";
    if (expected <= 10) return "top_half";
    return "avoid_relegation";
  }
  if (division === "C") {
    if (expected <= 4) return "title_fight";
    if (expected <= 12) return "top_half";
    return "avoid_relegation";
  }
  if (expected <= 8) return "title_fight";
  if (expected <= 24) return "top_half";
  return "avoid_relegation";
}

function normalizeSeasonGoal(goal, team = null) {
  const value = String(goal || "").trim();
  return seasonGoalDefinitions[value] ? value : defaultSeasonGoalForTeam(team);
}

function seasonGoalLabel(goal, team = null) {
  const id = normalizeSeasonGoal(goal, team);
  return seasonGoalDefinitions[id]?.label || seasonGoalDefinitions.top_half.label;
}

function seasonGoalProfile(manager = {}, team = null, defaultExpected = null) {
  const teamExpected = defaultExpected || (team?.id ? expectedTeamPosition(team.id) : 12);
  const goalId = normalizeSeasonGoal(manager.seasonGoal, team);
  const goal = seasonGoalDefinitions[goalId] || seasonGoalDefinitions.top_half;
  const defaultId = defaultSeasonGoalForTeam(team);
  const defaultGoal = seasonGoalDefinitions[defaultId] || seasonGoalDefinitions.top_half;
  const ambitionGap = goal.ambition - defaultGoal.ambition;
  const expectedPosition = ambitionGap >= 0
    ? Math.min(teamExpected, goal.expectedPosition)
    : Math.min(goal.expectedPosition, teamExpected + Math.abs(ambitionGap) * 2 + 2);
  const teamMinimumPpg = teamExpected <= 4 ? 1.64 : teamExpected <= 8 ? 1.36 : teamExpected <= 12 ? 1.08 : teamExpected <= 16 ? 0.86 : 0.68;
  const minimumPpg = ambitionGap >= 0
    ? Math.max(goal.minimumPpg, teamMinimumPpg)
    : Math.max(goal.minimumPpg, teamMinimumPpg - 0.25);
  return {
    id: goalId,
    label: goal.label,
    defaultId,
    ambition: goal.ambition,
    defaultAmbition: defaultGoal.ambition,
    ambitionGap,
    expectedPosition: clamp(Math.round(expectedPosition), 1, 24),
    minimumPpg: clampNumber(minimumPpg, 0.45, 2.25),
    pressure: goal.pressure,
    tolerance: goal.tolerance
  };
}

function competitionGoalEntriesForTeam(room, team = null) {
  if (!team?.id) {
    return [];
  }
  const division = String(team.division || "A").toUpperCase();
  const uf = String(team.uf || "").toUpperCase();
  const entries = [];
  const pushEntry = (entry) => {
    if (!entry?.id || entries.some((item) => item.id === entry.id)) {
      return;
    }
    entries.push(entry);
  };
  if (!team.stateOnly) {
    pushEntry({
      id: `brasileirao-${division.toLowerCase()}`,
      name: `Brasileirao Serie ${division}`,
      type: "league"
    });
  }
  if (uf && stateChampionshipFormats[uf]) {
    const stateId = `estadual-${uf.toLowerCase()}-a`;
    pushEntry({
      id: stateId,
      name: competitionNameForMatch({ competitionId: stateId }),
      type: "state"
    });
  }
  if (northeastUfs.has(uf)) {
    pushEntry({ id: "copa-nordeste", name: "Copa do Nordeste", type: "cup" });
  }
  if (copaVerdeUfs.has(uf)) {
    pushEntry({ id: "copa-verde", name: "Copa Verde", type: "cup" });
  }
  pushEntry({ id: "copa-brasil", name: "Copa do Brasil", type: "cup" });
  const supercopaIds = room ? new Set(supercopaParticipantIds(room)) : new Set();
  if (supercopaIds.has(team.id) || (division === "A" && configuredStrengthFromTeam(team) >= 22)) {
    pushEntry({ id: "supercopa-brasil", name: "Supercopa do Brasil", type: "cup" });
  }
  if (room) {
    for (const competition of publicCompetitions(room, { includeExtras: true, includeMatches: false })) {
      const competitionId = String(competition.id || "");
      if (!competitionId) {
        continue;
      }
      const teamIds = new Set([
        ...(Array.isArray(competition.teamIds) ? competition.teamIds : []),
        ...(Array.isArray(competition.groups) ? competition.groups.flatMap((group) => group.teamIds || []) : [])
      ]);
      const ownLeague = competitionId === `brasileirao-${division.toLowerCase()}` && !team.stateOnly;
      if (!ownLeague && !teamIds.has(team.id)) {
        continue;
      }
      pushEntry({
        id: competitionId,
        name: competition.name || competition.shortName || competitionNameForMatch({ competitionId }),
        type: competition.familyId === "estaduais"
          ? "state"
          : competition.type === "league" || competition.type === "mixed" || competition.type === "group-knockout" && competitionId.startsWith("brasileirao-")
            ? "league"
            : "cup"
      });
    }
  }
  return entries;
}

function competitionGoalWeight(entry = {}) {
  const id = String(entry.id || "").toLowerCase();
  if (id.startsWith("estadual-")) return 0.45;
  if (id === "supercopa-brasil") return 0.55;
  if (id === "copa-nordeste" || id === "copa-verde") return 0.58;
  if (id === "copa-brasil") return 0.85;
  if (id.startsWith("brasileirao-")) return 1;
  if (entry.type === "state") return 0.45;
  if (entry.type === "cup") return 0.72;
  return 1;
}

function competitionImportanceForConfidence(matchOrId = "", maybeStage = "") {
  const competitionId = typeof matchOrId === "object"
    ? String(matchOrId.competitionId || matchOrId.familyId || "")
    : String(matchOrId || "");
  const stage = typeof matchOrId === "object"
    ? String(matchOrId.stage || "")
    : String(maybeStage || "");
  const id = competitionId.toLowerCase();
  const lowerStage = stage.toLowerCase();
  const finalLike = lowerStage.includes("final");
  if (id.startsWith("estadual-")) return finalLike ? 0.58 : 0.38;
  if (id === "supercopa-brasil") return 0.56;
  if (id === "copa-nordeste" || id === "copa-verde") return finalLike ? 0.72 : 0.5;
  if (id === "copa-brasil") {
    if (finalLike || lowerStage.includes("sf") || lowerStage.includes("qf") || lowerStage.includes("r16")) return 1.05;
    return 0.72;
  }
  if (id.startsWith("brasileirao-") || id === "brasileirao") return 1;
  if (id.includes("libertadores")) return 1.25;
  if (id.includes("sulamericana")) return 1.05;
  return finalLike ? 0.85 : 0.65;
}

function defaultCompetitionGoalForEntry(team = null, entry = {}) {
  const strength = configuredStrengthFromTeam(team);
  const division = String(team?.division || "A").toUpperCase();
  if (entry.id === "supercopa-brasil") {
    return strength >= 22 ? "champion" : "title_fight";
  }
  if (entry.type === "cup" || entry.type === "state") {
    if (strength >= 22) return "title_fight";
    if (strength >= 17 || (division === "B" && strength >= 14)) return "top_half";
    if (strength >= 8) return "survive";
    return "avoid_relegation";
  }
  return defaultSeasonGoalForTeam(team);
}

function normalizeCompetitionGoals(room, manager = {}, team = null, raw = {}) {
  const allowed = new Set(Object.keys(seasonGoalDefinitions));
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const normalized = {};
  for (const entry of competitionGoalEntriesForTeam(room, team)) {
    const value = String(source[entry.id] || "").trim();
    normalized[entry.id] = allowed.has(value) ? value : defaultCompetitionGoalForEntry(team, entry);
  }
  return normalized;
}

function competitionGoalForId(room, manager = {}, team = null, competitionId = "") {
  const goals = manager.competitionGoals && typeof manager.competitionGoals === "object" ? manager.competitionGoals : {};
  const id = String(competitionId || "").toLowerCase();
  if (goals[id]) {
    return goals[id];
  }
  const state = id.match(/^estadual-([a-z]{2})-[ab]$/i);
  if (state) {
    return goals[`estadual-${state[1].toLowerCase()}-a`] || goals[`estadual-${state[1].toLowerCase()}-b`] || manager.seasonGoal;
  }
  if (id.startsWith("brasileirao-")) {
    return goals[id] || manager.seasonGoal;
  }
  return goals[id] || manager.seasonGoal;
}

function competitionGoalProfileForId(room, manager = {}, team = null, competitionId = "") {
  return seasonGoalProfile({ ...manager, seasonGoal: competitionGoalForId(room, manager, team, competitionId) }, team);
}

function competitionGoalPressureProfile(room, manager = {}, team = null) {
  const entries = competitionGoalEntriesForTeam(room, team);
  if (!entries.length) {
    const profile = seasonGoalProfile(manager, team);
    return {
      averageAmbition: profile.ambition,
      averageDefaultAmbition: profile.defaultAmbition,
      averageGap: profile.ambitionGap,
      pressure: profile.pressure,
      count: 1
    };
  }
  let ambition = 0;
  let defaultAmbition = 0;
  let pressure = 0;
  let weightTotal = 0;
  for (const entry of entries) {
    const weight = competitionGoalWeight(entry);
    const profile = competitionGoalProfileForId(room, manager, team, entry.id);
    ambition += profile.ambition * weight;
    defaultAmbition += profile.defaultAmbition * weight;
    pressure += profile.pressure * weight;
    weightTotal += weight;
  }
  const divisor = weightTotal || entries.length || 1;
  return {
    averageAmbition: ambition / divisor,
    averageDefaultAmbition: defaultAmbition / divisor,
    averageGap: (ambition - defaultAmbition) / divisor,
    pressure: pressure / divisor,
    count: entries.length
  };
}

function competitionGoalsSummary(room, manager = {}, team = null) {
  const entries = competitionGoalEntriesForTeam(room, team);
  if (!entries.length) {
    return seasonGoalLabel(manager.seasonGoal, team);
  }
  return entries
    .slice(0, 4)
    .map((entry) => `${entry.name}: ${seasonGoalLabel(competitionGoalForId(room, manager, team, entry.id), team)}`)
    .join("; ");
}

function initialBoardConfidence(manager = {}, team = null, goalId = "", room = null) {
  const base = 72 + Number(manager.reputation || 50) * 0.12;
  if (!team) {
    return clampNumber(base, 58, 86);
  }
  const profile = seasonGoalProfile({ ...manager, seasonGoal: goalId || manager.seasonGoal }, team);
  const competitionProfile = competitionGoalPressureProfile(room, manager, team);
  const ambitionGap = (profile.ambitionGap + competitionProfile.averageGap) / 2;
  const strength = configuredStrengthFromTeam(team);
  const promiseBoost = ambitionGap > 0 ? ambitionGap * (strength >= 18 ? 8.5 : 6.5) : 0;
  const conservativePenalty = ambitionGap < 0 ? Math.abs(ambitionGap) * (strength >= 18 ? 7 : 4) : 0;
  const realismBonus = Math.abs(ambitionGap) < 0.25 ? 3 : 0;
  return clampNumber(base + promiseBoost + realismBonus - conservativePenalty, 35, 100);
}

function initialFanConfidence(manager = {}, team = null, goalId = "", room = null) {
  const base = 70 + Number(manager.reputation || 50) * 0.12;
  if (!team) {
    return clampNumber(base, 56, 84);
  }
  const profile = seasonGoalProfile({ ...manager, seasonGoal: goalId || manager.seasonGoal }, team);
  const competitionProfile = competitionGoalPressureProfile(room, manager, team);
  const ambitionGap = (profile.ambitionGap + competitionProfile.averageGap) / 2;
  const strength = configuredStrengthFromTeam(team);
  const conservativePenalty = ambitionGap < 0 ? Math.abs(ambitionGap) * (strength >= 18 ? 9 : 5) : 0;
  const ambitionBoost = ambitionGap > 0 ? ambitionGap * (strength >= 18 ? 10 : 8) : 0;
  const weakClubHope = strength < 12 && ambitionGap > 0 ? ambitionGap * 2.5 : 0;
  return clampNumber(base + ambitionBoost + weakClubHope - conservativePenalty, 30, 100);
}

function scheduleNextJobOffer(room, manager, minRounds = 1, maxRounds = 10) {
  const min = Math.max(1, Math.round(Number(minRounds || 1)));
  const max = Math.max(min, Math.round(Number(maxRounds || min)));
  manager.nextOfferRound = Number(room.currentRound || 0) + min + Math.floor(Math.random() * (max - min + 1));
}

function addManagerNotification(manager, kind, title, body, options = {}) {
  if (!manager || manager.isBot) {
    return null;
  }
  manager.notifications = Array.isArray(manager.notifications) ? manager.notifications : [];
  const notification = {
    id: options.id || `${kind}-${Date.now().toString(36)}-${Math.floor(Math.random() * 9999).toString(36)}`,
    kind,
    title: String(title || "Notificacao").slice(0, 80),
    body: String(body || "").slice(0, 240),
    at: new Date().toISOString(),
    round: Number(options.round || 0),
    teamIds: Array.isArray(options.teamIds) ? options.teamIds.filter(Boolean).slice(0, 8) : [],
    priority: options.priority || "normal",
    read: false
  };
  manager.notifications.unshift(notification);
  manager.notifications = manager.notifications.slice(0, 16);
  return notification;
}

function notifyHumans(room, kind, title, body, options = {}) {
  for (const manager of humanManagers(room)) {
    if (options.exceptManagerId && manager.id === options.exceptManagerId) {
      continue;
    }
    addManagerNotification(manager, kind, title, body, options);
  }
}

function syncFixtureManagers(room, fixture = null) {
  const fixtures = fixture ? [fixture] : room.fixtures;
  for (const item of fixtures || []) {
    for (const match of item.matches || []) {
      match.homeManagerId = currentTeamManager(room, match.homeTeamId)?.id || ensureBotForTeam(room, match.homeTeamId).id;
      match.awayManagerId = currentTeamManager(room, match.awayTeamId)?.id || ensureBotForTeam(room, match.awayTeamId).id;
    }
  }
  refreshStandingsManagers(room);
}

function prepareTeamsForRound(room) {
  for (const team of teams) {
    ensureTeamSquadDepth(team);
  }
  for (const manager of room.managers) {
    if (manager.teamId) {
      manager.lineup = normalizeLineup(manager, manager.lineup);
    }
  }
}

function ensureTeamSquadDepth(team) {
  if (!team) {
    return;
  }
  const desired = [...squadShape];
  const hasGoalkeeper = team.squad.some((player) => player.position === "GOL" && isPlayerAvailable(player));
  if (!hasGoalkeeper) {
    team.squad.push(makeReplacementPlayer(team, "GOL", nextSquadNumber(team)));
  }
  while (team.squad.filter(isPlayerAvailable).length < 18) {
    const [position] = desired[team.squad.length % desired.length] || ["MC"];
    team.squad.push(makeReplacementPlayer(team, position, nextSquadNumber(team)));
  }
  enforceStarterWindow(team);
}

function nextSquadNumber(team) {
  const used = new Set(team.squad.map((player) => Number(player.number)));
  for (let number = 1; number <= 99; number += 1) {
    if (!used.has(number)) {
      return number;
    }
  }
  return 100 + team.squad.length;
}

function makeReplacementPlayer(team, position, number) {
  const seed = team.squad.length + number + team.id.length;
  const name = `${firstNames[seed % firstNames.length]} ${lastNames[(seed * 3) % lastNames.length]}`;
  const range = playerQualityRangeFromStrength(configuredStrengthFromTeam(team));
  const reserveFloor = Math.max(0, range.min - 18);
  const reserveCeiling = Math.max(reserveFloor + 2, range.min - 2);
  const player = {
    id: `${team.id}-ref-${Date.now().toString(36)}-${number}`,
    number,
    name,
    position,
    age: 18 + (seed % 15),
    quality: clamp(range.min - 10 + (seed % 9), reserveFloor, reserveCeiling),
    fitness: 94,
    morale: clamp(team.morale - 5 + (seed % 8), 45, 88),
    gamesInRow: 0,
    yellowCards: 0,
    suspendedRounds: 0,
    injuredRounds: 0
  };
  return ensurePlayerMetadata(team, player, team.squad.length, averageSquadQualityServer(team));
}

function ensureBotForTeam(room, teamId) {
  const existing = currentTeamManager(room, teamId);
  if (existing) {
    return existing;
  }

  const now = Date.now();
  const botNumber = room.managers.filter((manager) => manager.isBot).length;
  const bot = newManager(makeId("bot"), `Tecnico Rival ${botNumber + 1}`, now, { isBot: true, reputation: 45 });
  bot.coachName = aiCoachNames[botNumber % aiCoachNames.length];
  bot.teamId = teamId;
  bot.careerStatus = "employed";
  bot.lineup = defaultLineup(teamId);
  bot.penaltyTakerId = normalizePenaltyTaker(bot, "");
  bot.plan = aiPlan(bot, room);
  bot.ready = true;
  bot.acknowledgedResults = true;
  bot.adjustReady = true;
  room.managers.push(bot);
  pushLog(room, `${bot.coachName} assumiu ${teamById.get(teamId)?.name || "um clube"} interinamente.`);
  return bot;
}

function refreshStandingsManagers(room) {
  for (const row of Object.values(room.standings || {})) {
    row.managerId = currentTeamManager(room, row.teamId)?.id || row.managerId;
  }
}

function acceptJob(room, manager, teamId, options = {}) {
  const team = teamById.get(teamId);
  const oldTeamId = manager.teamId;
  const targetOwner = currentTeamManager(room, teamId);

  if (targetOwner && targetOwner.id !== manager.id) {
    if (targetOwner.isBot) {
      targetOwner.teamId = oldTeamId || "";
      targetOwner.lineup = oldTeamId ? defaultLineup(oldTeamId) : [];
      targetOwner.penaltyTakerId = oldTeamId ? normalizePenaltyTaker(targetOwner, "") : "";
      targetOwner.plan = oldTeamId ? aiPlan(targetOwner, room) : null;
      targetOwner.careerStatus = oldTeamId ? "employed" : "unemployed";
    } else {
      dismissManager(room, targetOwner, `${team.name} escolheu ${manager.managerName} para assumir o cargo.`, { fillOldTeam: false });
    }
  }

  manager.previousTeamId = oldTeamId || manager.previousTeamId || "";
  manager.teamId = teamId;
  manager.seasonGoal = normalizeSeasonGoal(options.seasonGoal, team);
  manager.competitionGoals = normalizeCompetitionGoals(room, manager, team, options.competitionGoals);
  manager.careerStatus = "employed";
  manager.firedAt = "";
  manager.dismissalReason = "";
  manager.badRun = 0;
  manager.lastConfidenceMatchKey = "";
  manager.boardConfidence = initialBoardConfidence(manager, team, manager.seasonGoal, room);
  manager.fanConfidence = initialFanConfidence(manager, team, manager.seasonGoal, room);
  manager.confidenceInitialized = true;
  manager.nextOfferRound = 0;
  manager.lastOfferRound = 0;
  manager.notifications = (manager.notifications || []).filter((notification) => !["job-offer", "job-interest", "dismissal"].includes(notification.kind));
  manager.lineup = defaultLineup(teamId);
  manager.penaltyTakerId = normalizePenaltyTaker(manager, "");
  manager.plan = null;
  manager.ready = false;
  manager.adjustReady = false;
  manager.acknowledgedResults = true;
  manager.jobHistory.push({
    at: new Date().toISOString(),
    teamId,
    fromTeamId: oldTeamId || "",
    round: room.currentRound,
    seasonGoal: manager.seasonGoal,
    competitionGoals: { ...manager.competitionGoals }
  });
  manager.reputation = clampNumber(Number(manager.reputation || 50) + 2, 25, 98);

  if (oldTeamId && oldTeamId !== teamId && !currentTeamManager(room, oldTeamId)) {
    ensureBotForTeam(room, oldTeamId);
  }

  syncFixtureManagers(room);
  addManagerNotification(manager, "career", "Contrato aceito", `${team.name} confirmou sua chegada. Metas: ${competitionGoalsSummary(room, manager, team)}.`, {
    teamIds: [teamId],
    priority: "high"
  });
  notifyHumans(room, "coach", "Mudanca de tecnico", `${team.shortName} contratou ${manager.coachName || manager.managerName}.`, {
    teamIds: [teamId],
    exceptManagerId: manager.id
  });
  pushLog(room, `${manager.managerName} aceitou proposta do ${team.name}.`);
}

function dismissManager(room, manager, reason, options = {}) {
  const oldTeamId = manager.teamId;
  if (!oldTeamId) {
    return;
  }

  manager.previousTeamId = oldTeamId;
  manager.teamId = "";
  manager.careerStatus = "unemployed";
  manager.firedAt = new Date().toISOString();
  manager.dismissalReason = reason;
  manager.dismissedCount = Number(manager.dismissedCount || 0) + 1;
  manager.lastConfidenceMatchKey = "";
  manager.reputation = clampNumber(Number(manager.reputation || 50) - 8, 20, 95);
  manager.boardConfidence = Math.min(Number(manager.boardConfidence || 35), 18);
  manager.fanConfidence = Math.min(Number(manager.fanConfidence || 42), 28);
  manager.lineup = [];
  manager.plan = null;
  manager.ready = true;
  manager.adjustReady = true;
  manager.acknowledgedResults = true;

  if (options.fillOldTeam !== false) {
    ensureBotForTeam(room, oldTeamId);
  }

  scheduleNextJobOffer(room, manager, 1, 10);
  addManagerNotification(manager, "dismissal", "Demitido", `${teamById.get(oldTeamId)?.name || "Seu clube"} encerrou seu contrato. Novas propostas podem chegar por email nas proximas rodadas.`, {
    teamIds: [oldTeamId],
    priority: "urgent"
  });
  pushLog(room, `${manager.managerName} foi demitido: ${reason}`);
}

function evaluateCareers(room) {
  if (room.settings?.coachChanges === "no") {
    return;
  }

  for (const manager of humanManagers(room)) {
    if (!manager.teamId) {
      continue;
    }
    const snapshot = performanceSnapshot(room, manager);
    if (!snapshot.recentMatch && (!snapshot.row || snapshot.row.played < 1)) {
      continue;
    }

    updateManagerConfidence(room, manager, snapshot);
    manager.reputation = clampNumber(Number(manager.reputation || 50) + (snapshot.score - 55) / 12, 20, 98);
    const tolerance = Number(snapshot.goalTolerance || 5);
    const playedForPressure = Number(snapshot.row?.played || 0);
    const badForLong = playedForPressure >= 4
      && (
        snapshot.ppg < snapshot.minimumPpg - 0.08
        || snapshot.position > snapshot.expectedPosition + tolerance
        || Number(manager.boardConfidence || 80) < 32
      );

    if (badForLong) {
      manager.badRun = Number(manager.badRun || 0) + (Number(manager.boardConfidence || 80) < 24 ? 2 : 1);
    } else {
      manager.badRun = Math.max(0, Number(manager.badRun || 0) - 1);
    }

    const board = Number(manager.boardConfidence || 80);
    const fans = Number(manager.fanConfidence || 80);
    const confidenceCollapse = playedForPressure >= 6 && (board <= 18 || (board <= 28 && fans <= 36));
    const dismissalLimit = snapshot.goalPressure >= 1.25 ? 3 : snapshot.goalPressure <= 0.9 ? 5 : 4;
    if (manager.badRun >= dismissalLimit || confidenceCollapse) {
      const team = teamById.get(manager.teamId);
      dismissManager(room, manager, `${team.name} perdeu confianca apos rendimento abaixo do esperado.`, { fillOldTeam: true });
    }
  }
  updateCareerNotifications(room);
  syncFixtureManagers(room);
}

function updateManagerConfidence(room, manager, snapshot) {
  const row = snapshot.row;
  const played = Math.max(1, Number(row?.played || (snapshot.recentMatch ? 1 : 0)));
  const matchKey = confidenceMatchKey(snapshot.recentMatch);
  const freshRecent = Boolean(matchKey && manager.lastConfidenceMatchKey !== matchKey);
  const last = freshRecent ? snapshot.recentResult || "" : "";
  const resultDelta = last === "V" ? 3.8 : last === "E" ? (snapshot.position <= snapshot.expectedPosition ? 0.8 : -1.0) : last === "D" ? -4.8 : 0;
  const expectedDelta = row ? clampNumber((snapshot.expectedPosition - snapshot.position) * 0.95, -9, 9) : 0;
  const ppgDelta = row ? clampNumber((snapshot.ppg - snapshot.minimumPpg) * 12, -10, 10) : 0;
  const goalDelta = row ? clampNumber(Number(row.goalDifference || 0) / played * 2.2, -3.5, 3.5) : 0;
  const pressure = Number(snapshot.goalPressure || (snapshot.expectedPosition <= 5 ? 1.18 : snapshot.expectedPosition <= 10 ? 1.04 : 0.92));
  const currentBoard = managerBoardConfidence(manager, teamById.get(manager.teamId));
  const currentFans = managerFanConfidence(manager, teamById.get(manager.teamId));
  const recentImpact = freshRecent ? recentMatchConfidenceImpact(room, manager, snapshot) : { board: 0, fans: 0 };
  const competitionWeight = freshRecent ? competitionImportanceForConfidence(snapshot.recentMatch) : 1;
  const tableWeight = freshRecent ? Math.max(0.25, competitionWeight) : 1;
  let boardDelta = ((resultDelta * 0.5 + recentImpact.board) * pressure * competitionWeight)
    + expectedDelta * 0.45 * tableWeight
    + ppgDelta * 0.45 * tableWeight;
  let fanDelta = (resultDelta * 1.0 + goalDelta + recentImpact.fans) * competitionWeight
    + expectedDelta * 0.28 * tableWeight
    + ppgDelta * 0.25 * tableWeight;
  if (last === "V") {
    boardDelta = Math.max(boardDelta, competitionWeight >= 0.65 ? 1.0 : 0.45);
    fanDelta = Math.max(fanDelta, competitionWeight >= 0.65 ? 1.8 : 0.9);
  } else if (last === "E") {
    boardDelta = clampNumber(boardDelta, competitionWeight <= 0.55 ? -2.8 : -5.5, 4.2);
    fanDelta = clampNumber(fanDelta, competitionWeight <= 0.55 ? -3.8 : -7.0, 5.2);
  } else if (last === "D") {
    const maxBoardDrop = competitionWeight <= 0.55 ? -4.8 : competitionWeight <= 0.75 ? -7.5 : -13;
    const maxFanDrop = competitionWeight <= 0.55 ? -6.5 : competitionWeight <= 0.75 ? -9.5 : -16;
    boardDelta = Math.max(boardDelta, maxBoardDrop);
    fanDelta = Math.max(fanDelta, maxFanDrop);
  }
  boardDelta = clampNumber(boardDelta, -14, 8);
  fanDelta = clampNumber(fanDelta, -18, 10);
  manager.boardConfidence = clampNumber(currentBoard + boardDelta, 0, 100);
  manager.fanConfidence = clampNumber(currentFans + fanDelta, 0, 100);
  if (matchKey) {
    manager.lastConfidenceMatchKey = matchKey;
  }

  if (manager.boardConfidence <= 30 && Number(manager.badRun || 0) >= 2) {
    addManagerNotification(manager, "pressure", "Diretoria pressionando", "A diretoria esta incomodada com os resultados recentes. Mais uma sequencia ruim pode custar o cargo.", {
      teamIds: [manager.teamId],
      priority: "high",
      round: room.currentRound
    });
  }
  if (manager.fanConfidence <= 35 && last === "D") {
    addManagerNotification(manager, "supporters", "Torcida impaciente", "A confianca da torcida caiu e isso deve pesar na bilheteria dos proximos jogos em casa.", {
      teamIds: [manager.teamId],
      priority: "normal",
      round: room.currentRound
    });
  }
}

function confidenceMatchKey(match) {
  if (!match) {
    return "";
  }
  return [
    match.fixtureRound || match.competitionRound || "",
    match.competitionId || match.familyId || "",
    match.stage || "",
    match.homeTeamId || "",
    match.awayTeamId || "",
    Number(match.homeGoals ?? -1),
    Number(match.awayGoals ?? -1)
  ].join("|");
}

function latestMatchForManager(room, manager) {
  if (!manager?.teamId) {
    return null;
  }
  const results = Array.isArray(room.results) ? room.results : [];
  for (let fixtureIndex = results.length - 1; fixtureIndex >= 0; fixtureIndex -= 1) {
    const fixture = results[fixtureIndex];
    for (const match of [...(fixture.matches || [])].reverse()) {
      if ((match.homeTeamId === manager.teamId || match.awayTeamId === manager.teamId)
        && match.homeGoals !== null
        && match.homeGoals !== undefined) {
        return {
          ...match,
          fixtureRound: fixture.round || fixture.competitionRound || fixtureIndex + 1,
          fixtureName: fixture.competitionName || competitionNameForMatch(match)
        };
      }
    }
  }
  return null;
}

function matchResultForTeam(match, teamId) {
  if (!match) {
    return "";
  }
  const home = match.homeTeamId === teamId;
  const ownGoals = Number(home ? match.homeGoals : match.awayGoals);
  const opponentGoals = Number(home ? match.awayGoals : match.homeGoals);
  if (ownGoals > opponentGoals) return "V";
  if (ownGoals < opponentGoals) return "D";
  return "E";
}

function recentMatchConfidenceImpact(room, manager, snapshot) {
  const match = snapshot.recentMatch;
  if (!match || !manager?.teamId) {
    return { board: 0, fans: 0 };
  }
  const team = teamById.get(manager.teamId);
  const opponentId = match.homeTeamId === manager.teamId ? match.awayTeamId : match.homeTeamId;
  const opponent = teamById.get(opponentId);
  const result = snapshot.recentResult || matchResultForTeam(match, manager.teamId);
  const teamStrength = teamStrengthValue(team);
  const opponentStrength = teamStrengthValue(opponent);
  const gap = clampNumber((teamStrength - opponentStrength) / 18, -4, 4);
  const goalProfile = competitionGoalProfileForId(room, manager, team, match.competitionId || match.familyId || "");
  const ambitious = goalProfile.ambition >= 4;
  const conservative = goalProfile.ambition <= 2;
  const cupLike = String(match.competitionId || "").includes("copa") || String(match.stage || "").includes("final");
  const finalLike = String(match.stage || "").includes("final");
  const competitionWeight = competitionImportanceForConfidence(match);
  let board = 0;
  let fans = 0;

  if (result === "V") {
    board += conservative ? 2.4 : 1.5;
    fans += 2.7;
    if (gap < -0.4) {
      board += Math.min(4.2, Math.abs(gap) * 1.4);
      fans += Math.min(5.0, Math.abs(gap) * 1.8);
    }
    if (finalLike || (cupLike && ambitious)) {
      board += 2.4 * competitionWeight;
      fans += 3.2 * competitionWeight;
    }
  } else if (result === "E") {
    board += gap < -0.5 ? 1.0 : gap > 0.8 ? -1.8 : 0.1;
    fans += gap > 0.6 ? -2.0 : 0.2;
  } else if (result === "D") {
    board -= conservative ? 1.5 : ambitious ? 4.0 : 2.8;
    fans -= conservative ? 3.2 : ambitious ? 5.0 : 4.0;
    if (gap > 0.4) {
      board -= Math.min(4.0, gap * 1.45);
      fans -= Math.min(5.2, gap * 1.9);
    }
    if (finalLike || (cupLike && ambitious)) {
      board -= 2.8 * competitionWeight;
      fans -= 3.6 * competitionWeight;
    }
  }

  return {
    board: clampNumber(board, -8, 7),
    fans: clampNumber(fans, -10, 8)
  };
}

function updateCareerNotifications(room) {
  for (const manager of humanManagers(room)) {
    if (room.settings?.coachChanges === "no") {
      continue;
    }
    if (!manager.teamId) {
      if (!manager.nextOfferRound) {
        scheduleNextJobOffer(room, manager, 1, 10);
      }
      if (Number(room.currentRound || 0) >= Number(manager.nextOfferRound || 0) && Number(manager.lastOfferRound || 0) !== Number(room.currentRound || 0)) {
        const offers = publicJobOffers(room, manager, { ignoreDelay: true }).slice(0, 4);
        if (offers.length) {
          manager.lastOfferRound = Number(room.currentRound || 0);
          addManagerNotification(manager, "job-offer", "Email de proposta", `${offers.length} clube${offers.length > 1 ? "s" : ""} entrou em contato. Abra a Central de Empregos para escolher se aceita alguma oferta.`, {
            teamIds: offers.map((offer) => offer.teamId),
            priority: "urgent",
            round: room.currentRound
          });
        }
      }
      continue;
    }

    if (!manager.nextOfferRound) {
      scheduleNextJobOffer(room, manager, 5, 12);
    }
    const snapshot = performanceSnapshot(room, manager);
    if (Number(room.currentRound || 0) >= Number(manager.nextOfferRound || 0) && snapshot.row?.played >= 6) {
      const offers = publicJobOffers(room, manager, { ignoreDelay: true }).slice(0, 3);
      if (offers.length && (snapshot.score >= 58 || Math.random() < 0.28)) {
        addManagerNotification(manager, "job-interest", "Clubes de olho", `${offers.map((offer) => offer.teamName).slice(0, 3).join(", ")} demonstraram interesse no seu trabalho.`, {
          teamIds: offers.map((offer) => offer.teamId),
          priority: "normal",
          round: room.currentRound
        });
      }
      scheduleNextJobOffer(room, manager, 5, 12);
    }
  }
}

function advanceAfterResults(room) {
  room.currentRound += 1;
  room.liveRound = null;
  openCurrentRound(room);
}

function beginTransferWindow(room) {
  const rounds = transferWindowRounds(room);
  const currentRound = Math.max(1, Math.round(Number(room.currentRound || 1)));
  const index = Math.max(0, rounds.indexOf(currentRound));
  const nextFixtureTitle = fixtureTitleForRoom(room.currentFixture, currentRound);
  beginPhase(room, "market");
  pushLog(room, `Janela de transferencia ${index + 1}/${rounds.length || 1} aberta antes de ${nextFixtureTitle}.`);
  notifyHumans(room, "transfer", "Janela de transferencia aberta", `Mercado aberto antes de ${nextFixtureTitle}. Envie ofertas ou marque pronto para seguir.`, {
    priority: "high",
    round: currentRound
  });
}

function closeTransferWindow(room) {
  const currentRound = Math.max(1, Math.round(Number(room.currentRound || 1)));
  const nextFixtureTitle = fixtureTitleForRoom(room.currentFixture, currentRound);
  room.completedTransferWindowRounds = [
    ...new Set([...(Array.isArray(room.completedTransferWindowRounds) ? room.completedTransferWindowRounds : []), currentRound])
  ].sort((a, b) => a - b);
  for (const manager of room.managers) {
    manager.marketReady = true;
  }
  pushLog(room, `Janela de transferencia antes de ${nextFixtureTitle} encerrada.`);
  openCurrentRound(room);
}

function openCurrentRound(room) {
  while (true) {
    ensureCompetitionProgression(room);
    trimEmptyFixtureTail(room);

    if (!room.fixtures.length || room.currentRound > room.fixtures.length) {
      finishRoomSeason(room);
      return;
    }

    const fixture = room.fixtures[room.currentRound - 1];
    if (!fixture?.matches?.length) {
      room.currentRound += 1;
      continue;
    }

    syncFixtureManagers(room, fixture);
    if (shouldOpenTransferWindow(room)) {
      beginTransferWindow(room);
      return;
    }

    if (fixtureHasHumanTeam(room, fixture)) {
      beginPhase(room, "planning");
      pushLog(room, `Rodada ${room.currentRound} aberta para planejamento.`);
      return;
    }

    if (hasUnemployedHuman(room)) {
      simulateRound(room);
      beginPhase(room, "results");
      room.phaseEndsAt = null;
      for (const manager of humanManagers(room).filter((item) => !item.teamId)) {
        manager.acknowledgedResults = false;
      }
      updateCareerNotifications(room);
      pushLog(room, `Rodada ${room.currentRound} simulada enquanto voce aguarda propostas.`);
      return;
    }

    if (shouldShowNonHumanFixture(room, fixture)) {
      beginLiveRound(room);
      return;
    }

    simulateRound(room);
    room.currentRound += 1;
    room.liveRound = null;
  }
}

function finishRoomSeason(room) {
  finishSeasonProgression(room);
  room.phase = "seasonSummary";
  room.phaseStartedAt = Date.now();
  room.phaseEndsAt = null;
  room.pausedAt = null;
  room.liveRound = null;
  const champion = room.lastSeasonSummary?.competitions?.find((competition) => competition.id === "brasileirao-a")?.champion
    || sortedStandings(room).find((row) => (row.team?.division || "A") === "A")?.team
    || sortedStandings(room)[0]?.team;
  if (champion?.teamId) {
    pushLog(room, `${teamById.get(champion.teamId).name} foi campeao da Serie A.`);
  } else if (champion?.name) {
    pushLog(room, `${champion.name} foi campeao da Serie A.`);
  }
  room.updatedAt = new Date().toISOString();
}

function finishSeasonProgression(room) {
  if (room.seasonResolved) {
    return;
  }
  returnSeasonLoans(room);
  room.seasonYear = Number(room.settings?.seasonStart || room.seasonYear || 2026);
  const beforeYear = room.seasonYear;
  for (const team of teams) {
    evolveYouthAcademy(team, beforeYear);
    for (const player of team.squad) {
      player.age = Number(player.age || 24) + 1;
      player.fitness = 100;
      player.gamesInRow = 0;
      player.yellowCards = 0;
      player.suspendedRounds = 0;
      player.injuredRounds = 0;
      if (player.age <= 23) {
        player.quality = clamp(Number(player.quality || 60) + (Math.random() < 0.65 ? 1 : 0), 35, 96);
      } else if (player.age >= 34) {
        player.quality = clamp(Number(player.quality || 60) - (Math.random() < 0.55 ? 1 : 0), 35, 96);
      }
      player.contractUntil = Number(player.contractUntil || beforeYear + 1);
      if (room.settings?.contracts !== "no" && player.contractUntil <= beforeYear) {
        player.contractUntil = beforeYear + 1 + Math.floor(Math.random() * 3);
        player.salary = Math.round(playerMonthlySalary(player) * 1.04);
      }
      ensurePlayerMetadata(team, player, 0, averageSquadQualityServer(team));
    }
    applyRetirementsAndYouth(team, beforeYear);
    refreshTeamStrengthFromSquad(team);
  }

  const grouped = sortedStandingsByDivision(room);
  awardSeasonPrizeMoney(room, grouped);
  applyClubDevelopmentProgression(room, grouped, beforeYear);
  const changes = seasonDivisionChanges(room, grouped);
  const nextQualificationState = buildNextSeasonQualificationState(room, grouped, changes, beforeYear);
  room.lastSeasonSummary = buildSeasonSummary(room, grouped, changes, beforeYear);
  room.seasonSummaries = [...(room.seasonSummaries || []), room.lastSeasonSummary].slice(-20);
  room.history = [...(room.history || []), ...room.lastSeasonSummary.historyEvents].slice(-300);
  for (const change of changes) {
    for (const team of change.relegated) {
      team.division = change.lower;
    }
    for (const team of change.promoted) {
      team.division = change.upper;
    }
    if (change.promoted.length || change.relegated.length) {
      pushLog(room, `${divisionTierLabel(change.lower)} divisao subiu ${change.promoted.map((team) => team.shortName).join(", ") || "nenhum"}; ${divisionTierLabel(change.upper)} divisao caiu ${change.relegated.map((team) => team.shortName).join(", ") || "nenhum"}.`);
    }
  }
  applySerieDQualification(room, nextQualificationState.serieDTeamIds);
  room.qualificationState = nextQualificationState;
  room.seasonResolved = true;
}

function startNextSeason(room) {
  const currentYear = Number(room.settings?.seasonStart || room.seasonYear || 2026);
  const nextYear = currentYear + 1;
  room.settings = normalizeSettings({ ...room.settings, seasonStart: nextYear });
  room.seasonYear = nextYear;
  room.seasonResolved = false;
  room.prizeMoneyPaid = false;
  room.results = [];
  room.currentRound = 1;
  room.completedTransferWindowRounds = [];
  ensureDivisionOpponents(room, new Set(room.managers.map((manager) => manager.teamId).filter(Boolean)));
  room.fixtures = generateDivisionFixtures(room);
  room.standings = createStandings(room.managers);
  for (const manager of room.managers) {
    if (manager.teamId) {
      const team = teamById.get(manager.teamId);
      manager.seasonGoal = normalizeSeasonGoal(manager.seasonGoal, team);
      manager.competitionGoals = normalizeCompetitionGoals(room, manager, team, manager.competitionGoals);
      manager.lineup = normalizeLineup(manager, manager.lineup);
      manager.penaltyTakerId = normalizePenaltyTaker(manager, manager.penaltyTakerId);
    }
    manager.ready = Boolean(manager.isBot || !manager.teamId);
    manager.acknowledgedResults = Boolean(manager.isBot || !manager.teamId);
    manager.adjustReady = Boolean(manager.isBot || !manager.teamId);
    manager.halftimePlan = null;
  }
  applyOffseasonAiTransfers(room);
  pushLog(room, `Temporada ${nextYear} iniciada automaticamente.`);
  openCurrentRound(room);
}

function applyClubDevelopmentProgression(room, grouped, seasonYear) {
  const rowsByTeam = new Map();
  for (const [division, rows] of Object.entries(grouped || {})) {
    rows.forEach((row, index) => {
      rowsByTeam.set(row.teamId, {
        ...row,
        division,
        position: index + 1,
        totalTeams: rows.length
      });
    });
  }

  for (const team of teams) {
    if (!team?.id) {
      continue;
    }
    const row = rowsByTeam.get(team.id);
    const oldRating = clampNumber(Number(team.developmentRating ?? configuredStrengthFromTeam(team)), 1, 30);
    const oldStrength = clamp(Math.round(oldRating), 1, 30);
    const profile = clubDevelopmentProfile(team, row?.division || team.division || "D");
    const expected = expectedTeamPosition(team.id);
    const totalTeams = Math.max(1, Number(row?.totalTeams || 20));
    const played = Math.max(0, Number(row?.played || 0));
    const ppg = played ? Number(row.points || 0) / played : profile.expectedPpg;
    const positionScore = row
      ? clampNumber((expected - Number(row.position || expected)) / Math.max(4, totalTeams / 4), -1.4, 1.5)
      : 0;
    const ppgScore = clampNumber((ppg - profile.expectedPpg) / 0.7, -1.25, 1.35);
    const promotionBonus = row && Number(row.position || 99) <= 4 && oldStrength <= 15 ? 0.015 : 0;
    const relegationDrag = row && Number(row.position || 1) > totalTeams - 4 ? -0.018 : 0;
    const randomPulse = profile.randomMin + Math.random() * (profile.randomMax - profile.randomMin);
    const upsetPulse = Math.random() < profile.breakoutChance ? profile.breakoutBonus * Math.random() : 0;
    const badYearPulse = Math.random() < profile.badYearChance ? -profile.badYearPenalty * Math.random() : 0;
    const growthRate = clampNumber(
      profile.base
        + randomPulse
        + positionScore * profile.performanceWeight
        + ppgScore * profile.performanceWeight * 0.75
        + promotionBonus
        + relegationDrag
        + upsetPulse
        + badYearPulse,
      profile.min,
      profile.max
    );
    const nextRating = clampNumber(oldRating * (1 + growthRate), 1, 30);
    team.developmentRating = Number(nextRating.toFixed(2));
    team.targetStrength = clamp(Math.round(nextRating), 1, 30);
    applyTeamDevelopmentToSquad(team, oldRating, nextRating, growthRate, row);
    refreshTeamStrengthFromSquad(team);

    const newStrength = configuredStrengthFromTeam(team);
    const manager = currentTeamManager(room, team.id);
    if (manager && !manager.isBot && Math.abs(newStrength - oldStrength) >= 1) {
      const direction = newStrength > oldStrength ? "evoluiu" : "perdeu nivel";
      addManagerNotification(manager, "club-development", "Forca do clube atualizada", `${team.shortName} ${direction}: ${oldStrength} -> ${newStrength}. Isso considera campanha, base, elenco e estrutura.`, {
        teamIds: [team.id],
        priority: "normal",
        round: room.currentRound
      });
    }
  }
  pushLog(room, `Forca dos clubes recalculada para ${seasonYear + 1}.`);
}

function clubDevelopmentProfile(team, division = "D") {
  const strength = configuredStrengthFromTeam(team);
  const tier = String(division || team?.division || "D").toUpperCase();
  const profiles = {
    A: { base: -0.006, randomMin: -0.012, randomMax: 0.045, min: -0.07, max: 0.075, performanceWeight: 0.022, expectedPpg: strength >= 21 ? 1.72 : strength >= 18 ? 1.35 : 1.0, breakoutChance: 0.07, breakoutBonus: 0.025, badYearChance: 0.13, badYearPenalty: 0.035 },
    B: { base: 0.002, randomMin: -0.015, randomMax: 0.06, min: -0.07, max: 0.095, performanceWeight: 0.026, expectedPpg: strength >= 14 ? 1.58 : strength >= 12 ? 1.25 : 0.92, breakoutChance: 0.1, breakoutBonus: 0.035, badYearChance: 0.13, badYearPenalty: 0.035 },
    C: { base: 0.008, randomMin: -0.018, randomMax: 0.075, min: -0.065, max: 0.12, performanceWeight: 0.03, expectedPpg: strength >= 8 ? 1.5 : strength >= 7 ? 1.2 : 0.88, breakoutChance: 0.14, breakoutBonus: 0.04, badYearChance: 0.12, badYearPenalty: 0.03 },
    D: { base: 0.014, randomMin: -0.02, randomMax: 0.09, min: -0.06, max: 0.15, performanceWeight: 0.034, expectedPpg: strength >= 5 ? 1.48 : strength >= 3 ? 1.12 : 0.82, breakoutChance: 0.18, breakoutBonus: 0.05, badYearChance: 0.1, badYearPenalty: 0.028 }
  };
  return profiles[tier] || profiles.D;
}

function applyTeamDevelopmentToSquad(team, oldRating, nextRating, growthRate, row = null) {
  if (!team || !Array.isArray(team.squad) || !team.squad.length) {
    return;
  }
  enforceStarterWindow(team);
  const range = playerQualityRangeFromStrength(nextRating);
  const strengthDelta = Number(nextRating || 0) - Number(oldRating || 0);
  const tableBoost = row && Number(row.position || 99) <= 4 ? 0.35 : row && Number(row.position || 1) > Number(row.totalTeams || 20) - 4 ? -0.35 : 0;
  const ranked = [...team.squad]
    .sort((a, b) => Number(b.starter || false) - Number(a.starter || false) || Number(b.quality || 0) - Number(a.quality || 0))
    .map((player, index) => [player.id, index]);
  const rankById = new Map(ranked);
  const squadAverage = averageSquadQualityServer(team);

  team.squad.forEach((player, index) => {
    const rank = rankById.get(player.id) ?? index;
    const age = Number(player.age || 24);
    const potentialStars = clamp(Math.round(Number(player.potentialStars || (age <= 20 ? 3 : age <= 23 ? 2 : 1))), 1, 5);
    const youthBonus = age <= 18 ? 0.7 + potentialStars * 0.16 : age <= 21 ? 0.45 + potentialStars * 0.12 : age <= 24 ? 0.18 + potentialStars * 0.06 : 0;
    const veteranDrag = age >= 36 ? -1.3 : age >= 34 ? -0.75 : age >= 32 ? -0.32 : 0;
    const importanceBonus = rank < 11 ? 0.45 : rank < 18 ? 0.05 : -0.25;
    const randomness = Math.random() * 2.2 - 0.85;
    const naturalShift = strengthDelta * 1.25 + growthRate * 18 + youthBonus + veteranDrag + importanceBonus + tableBoost + randomness;
    let nextQuality = Math.round(Number(player.quality || range.min) + clampNumber(naturalShift, -4, 5));

    const starterCeiling = rank < 11 ? range.max + 2 : rank < 18 ? range.max - 4 : range.max - 8;
    const reserveFloor = rank < 11 ? Math.max(1, range.min - 2) : rank < 18 ? Math.max(1, range.min - 12) : Math.max(1, range.min - 18);
    if (nextQuality > starterCeiling) {
      nextQuality -= Math.ceil((nextQuality - starterCeiling) * 0.45);
    }
    if (nextQuality < reserveFloor && growthRate > 0) {
      nextQuality += Math.ceil((reserveFloor - nextQuality) * 0.25);
    }
    const hardCap = player.market?.topWorld ? 99 : player.market?.star ? 94 : 91;
    player.quality = clamp(nextQuality, 1, hardCap);
    player.morale = clamp(Math.round(Number(player.morale || 70) + tableBoost * 2 + (growthRate > 0 ? 1 : -1)), 25, 100);
    ensurePlayerMetadata(team, player, index, squadAverage);
  });
}

function applyRetirementsAndYouth(team, seasonYear) {
  const before = team.squad.length;
  team.squad = team.squad.filter((player) => {
    const age = Number(player.age || 24);
    const retireChance = age >= 40 ? 0.85 : age >= 38 ? 0.45 : age >= 36 ? 0.16 : 0;
    return Math.random() >= retireChance;
  });
  while (team.squad.length < Math.max(22, before)) {
    const position = squadShape[team.squad.length % squadShape.length]?.[0] || "MC";
    const player = makeYouthPlayer(team, seasonYear, team.squad.length, {
      position,
      age: 17 + Math.floor(Math.random() * 3)
    });
    player.id = `${team.id}-new-${Date.now().toString(36)}-${team.squad.length}`;
    player.number = nextSquadNumber(team);
    player.academy = false;
    player.starter = false;
    player.fitness = 94;
    player.morale = clamp(Number(team.morale || 70) - 3 + Math.floor(Math.random() * 7), 45, 88);
    player.salary = Math.max(0, Math.round(playerMonthlySalary({ ...player, salary: 0 }) * 0.55));
    player.gamesInRow = 0;
    player.yellowCards = 0;
    player.suspendedRounds = 0;
    player.injuredRounds = 0;
    player.contractUntil = seasonYear + 3;
    team.squad.push(ensurePlayerMetadata(team, player, team.squad.length, averageSquadQualityServer(team)));
  }
  ensureYouthAcademyForTeam(team, seasonYear, 10);
}

function refreshTeamStrengthFromSquad(team) {
  const squad = team.squad || [];
  const avg = (positions) => {
    const players = squad.filter((player) => positions.includes(player.position)).sort((a, b) => Number(b.quality || 0) - Number(a.quality || 0)).slice(0, 5);
    if (!players.length) return 58;
    return Math.round(players.reduce((sum, player) => sum + Number(player.quality || 58), 0) / players.length);
  };
  team.attack = clamp(avg(["ATA", "PD", "PE", "MEI"]), 45, 95);
  team.midfield = clamp(avg(["VOL", "MC", "MEI"]), 45, 95);
  team.defense = clamp(avg(["GOL", "ZAG", "LD", "LE", "VOL"]), 45, 95);
  team.morale = clamp(Number(team.morale || 70) + (Math.random() < 0.5 ? 1 : -1), 35, 95);
  team.financialPower = Number(Math.max(0.5, Number(team.financialPower || team.budget || 1)).toFixed(2));
  team.strength = calculateTeamStrengthFromSquad(team);
  if (!Number.isFinite(Number(team.developmentRating))) {
    team.developmentRating = team.strength;
  }
}

function applyOffseasonAiTransfers(room) {
  const controlledTeamIds = new Set(humanManagers(room).map((manager) => manager.teamId).filter(Boolean));
  for (const team of teams) {
    if (controlledTeamIds.has(team.id)) {
      continue;
    }
    ensureTeamSquadDepth(team);
    const average = averageSquadQualityServer(team);
    const weakPlayers = team.squad.filter((player) => Number(player.quality || 0) < average - 6 && !player.market?.star).slice(0, 2);
    for (const player of weakPlayers) {
      player.market = normalizePlayerMarket({ ...player.market, listed: true }, player, team, 18, average);
    }
    if (team.budget > 1.2 && Math.random() < 0.55) {
      const position = squadShape[Math.floor(Math.random() * squadShape.length)]?.[0] || "MC";
      const player = makeReplacementPlayer(team, position, nextSquadNumber(team));
      player.quality = clamp(Math.round(average + 1 + Math.random() * 5), 45, 84);
      player.age = 19 + Math.floor(Math.random() * 11);
      player.salary = playerMonthlySalary(player);
      team.budget = Number(Math.max(0.2, team.budget - playerMarketValue(player) / 1000).toFixed(2));
      team.squad.push(ensurePlayerMetadata(team, player, team.squad.length, average));
    }
    refreshTeamStrengthFromSquad(team);
  }
}

function seasonDivisionChanges(room, grouped) {
  const serieBPromotedIds = serieBPromotedTeamIds(room);
  const serieCFirst = stageStandings(room, "serie-c-first", "C");
  const serieCPromotedIds = room.competitionState?.serieC?.promotedTeamIds || [];
  const serieDPromotedIds = room.competitionState?.serieD?.promotedTeamIds || [];

  return [
    {
      upper: "A",
      lower: "B",
      relegated: (grouped.A || []).slice(-4).map((row) => row.team).filter(Boolean),
      promoted: serieBPromotedIds.map((teamId) => teamById.get(teamId)).filter(Boolean)
    },
    {
      upper: "B",
      lower: "C",
      relegated: (grouped.B || []).slice(-4).map((row) => row.team).filter(Boolean),
      promoted: serieCPromotedIds.map((teamId) => teamById.get(teamId)).filter(Boolean)
    },
    {
      upper: "C",
      lower: "D",
      relegated: (serieCFirst.length ? serieCFirst : (grouped.C || [])).slice(-SERIE_C_RELEGATED).map((row) => row.team || teamById.get(row.teamId)).filter(Boolean),
      promoted: serieDPromotedIds.map((teamId) => teamById.get(teamId)).filter(Boolean)
    }
  ];
}

function buildNextSeasonQualificationState(room, grouped, changes, year) {
  const nextYear = Number(year || 2026) + 1;
  const champions = {
    serieA: publicCompetitionChampionId(room, "brasileirao-a", grouped.A),
    serieC: publicCompetitionChampionId(room, "brasileirao-c", grouped.C),
    serieD: publicCompetitionChampionId(room, "brasileirao-d", grouped.D),
    copaBrasil: genericCupChampionId(room, "copa-brasil"),
    copaNordeste: regionalCupChampionId(room, "copaNordeste", "copa-nordeste"),
    copaVerde: regionalCupChampionId(room, "copaVerde", "copa-verde")
  };
  const stateSeries = nextStateSeries(room);
  const serieDTeamIds = nextSerieDParticipants(room, changes);
  const serieAIds = nextDivisionTeamIds(grouped.A || [], changes.find((change) => change.upper === "A" && change.lower === "B"));
  const specialEntrants = uniqueTeamIds([
    champions.copaNordeste,
    champions.copaVerde,
    champions.serieC,
    champions.serieD
  ]);
  const copaBrasil = buildCopaBrasilStages({
    serieAIds,
    specialEntrants,
    stateQualifierTeamIds: stateQualifiersByQuota(room, copaBrasilFederationSlots2026)
  });
  const copaNordesteTeamIds = buildRegionalParticipants(room, northeastUfs, COPA_NORDESTE_TEAM_COUNT, 2);
  const copaVerdeTeamIds = buildRegionalParticipants(room, copaVerdeUfs, COPA_VERDE_TEAM_COUNT, 2);
  const supercopaTeamIds = uniqueTeamIds([champions.serieA, champions.copaBrasil, ...(grouped.A || []).map((row) => row.teamId)]).slice(0, 2);
  return normalizeQualificationState({
    seasonYear: nextYear,
    generatedFromSeason: year,
    stateSeries,
    serieDTeamIds,
    copaBrasil,
    copaNordesteTeamIds,
    copaVerdeTeamIds,
    supercopaTeamIds,
    champions
  }, nextYear);
}

function nextDivisionTeamIds(currentRows = [], change = null) {
  const relegated = new Set((change?.relegated || []).map((team) => team.id));
  return uniqueTeamIds([
    ...currentRows.map((row) => row.teamId).filter((teamId) => !relegated.has(teamId)),
    ...(change?.promoted || []).map((team) => team.id)
  ]);
}

function publicCompetitionChampionId(room, competitionId, fallbackRows = []) {
  if (competitionId === "brasileirao-c" && stageCompleted(room, "serie-c-final")) {
    return knockoutStageWinners(room, "serie-c-final")[0] || fallbackRows[0]?.teamId || "";
  }
  if (competitionId === "brasileirao-d" && stageCompleted(room, "serie-d-final")) {
    return knockoutStageWinners(room, "serie-d-final")[0] || fallbackRows[0]?.teamId || "";
  }
  return fallbackRows[0]?.teamId || "";
}

function genericCupChampionId(room, competitionId) {
  return room.competitionState?.genericCups?.[competitionId]?.championTeamId || "";
}

function regionalCupChampionId(room, stateKey, competitionId) {
  return room.competitionState?.[stateKey]?.championTeamId
    || genericCupChampionId(room, competitionId)
    || "";
}

function nextStateSeries(room) {
  const next = {};
  for (const [uf, format] of Object.entries(stateChampionshipFormats)) {
    const currentA = stateSeriesTeamIds(room, uf, format, "A");
    const currentB = stateSeriesTeamIds(room, uf, format, "B");
    const relegationSpots = Math.min(Number(format.relegated || 0), currentA.length, currentB.length);
    if (!relegationSpots) {
      next[uf] = { A: currentA, B: currentB };
      continue;
    }
    const stageA = `estadual-${uf.toLowerCase()}-a-fase`;
    const stageB = `estadual-${uf.toLowerCase()}-b-fase`;
    const rowsA = stageStandings(room, stageA, "", currentA).filter((row) => Number(row.played || 0) > 0);
    const rowsB = stageStandings(room, stageB, "", currentB).filter((row) => Number(row.played || 0) > 0);
    const relegated = (rowsA.length ? rowsA : currentA.map((teamId) => ({ teamId }))).slice(-relegationSpots).map((row) => row.teamId);
    const promoted = (rowsB.length ? rowsB : currentB.map((teamId) => ({ teamId }))).slice(0, relegationSpots).map((row) => row.teamId);
    next[uf] = {
      A: uniqueTeamIds([...currentA.filter((teamId) => !relegated.includes(teamId)), ...promoted]),
      B: uniqueTeamIds([...currentB.filter((teamId) => !promoted.includes(teamId)), ...relegated])
    };
  }
  return next;
}

function buildRegionalParticipants(room, ufSet, target, perState) {
  const byState = [];
  for (const uf of federationRankingUfs2026.filter((item) => ufSet.has(item))) {
    byState.push(...stateQualifierTeamIds(room, uf, perState));
  }
  const fallback = teams
    .filter((team) => ufSet.has(team.uf))
    .sort((a, b) => teamStrengthValue(b) - teamStrengthValue(a) || a.name.localeCompare(b.name))
    .map((team) => team.id);
  return uniqueTeamIds([...byState, ...fallback]).slice(0, target);
}

function nextSerieDParticipants(room, changes) {
  const cRelegated = changes.find((change) => change.upper === "C" && change.lower === "D")?.relegated || [];
  const dPromotedIds = new Set(room.competitionState?.serieD?.promotedTeamIds || []);
  const cRelegatedIds = cRelegated.map((team) => team.id).filter(Boolean);
  const returningFromSecondPhase = serieDReturningQualifiers(room, dPromotedIds).slice(0, SERIE_D_RETURNING_QUALIFIER_TARGET);
  const stateQualifiers = stateQualifiersByQuota(room, serieDStateSlots2026, { allowNational: false }).slice(0, SERIE_D_STATE_QUALIFIER_TARGET);
  const currentD = teams
    .filter((team) => (team.division || "D") === "D" || team.stateOnly)
    .sort((a, b) => teamStrengthValue(b) - teamStrengthValue(a) || a.name.localeCompare(b.name))
    .map((team) => team.id)
    .filter((teamId) => !dPromotedIds.has(teamId));
  const humanTeamIds = humanManagers(room).map((manager) => manager.teamId).filter(Boolean);
  return uniqueTeamIds([
    ...cRelegatedIds,
    ...returningFromSecondPhase,
    ...stateQualifiers,
    ...humanTeamIds.filter((teamId) => teamById.get(teamId)?.division === "D"),
    ...currentD
  ]).slice(0, SERIE_D_TARGET_TEAMS);
}

function serieDReturningQualifiers(room, promotedIds = new Set()) {
  const generated = room.competitionState?.serieD?.generatedStages || {};
  const firstKnockout = ["serie-d-r64", "serie-d-r32", "serie-d-r16", "serie-d-qf", "serie-d-sf"].find((stage) => generated[stage]?.teamIds?.length);
  const fromKnockout = firstKnockout ? generated[firstKnockout].teamIds : [];
  const fromGroups = (room.competitionState?.serieD?.groups || []).flatMap((group) => (
    stageStandings(room, "serie-d-group", "D", group.teamIds).slice(0, 4).map((row) => row.teamId)
  ));
  return uniqueTeamIds([...(fromKnockout || []), ...fromGroups])
    .filter((teamId) => !promotedIds.has(teamId))
    .sort((a, b) => {
      const left = teamById.get(a);
      const right = teamById.get(b);
      return teamStrengthValue(right) - teamStrengthValue(left) || String(left?.name || "").localeCompare(String(right?.name || ""));
    });
}

function applySerieDQualification(room, serieDTeamIds = []) {
  const selected = new Set(uniqueTeamIds(serieDTeamIds).slice(0, SERIE_D_TARGET_TEAMS));
  const protectedIds = new Set(humanManagers(room).map((manager) => manager.teamId).filter(Boolean));
  for (const team of teams) {
    if (selected.has(team.id)) {
      team.division = "D";
      team.stateOnly = false;
      continue;
    }
    if ((team.division || "") === "D" && !protectedIds.has(team.id)) {
      team.stateOnly = true;
    }
  }
}

function buildSeasonSummary(room, grouped, changes, year) {
  const byCompetition = publicStandingsByCompetition(room, grouped);
  const competitions = publicCompetitions(room).map((competition) => {
    const rows = byCompetition[competition.id] || grouped[competition.standingsKey] || [];
    const orderedRows = [...rows].sort(comparePublicStandingRows);
    const knockoutChampionId = competition.standingsKey === "D" && stageCompleted(room, "serie-d-final")
      ? knockoutStageWinners(room, "serie-d-final")[0]
      : competition.standingsKey === "C" && stageCompleted(room, "serie-c-final")
        ? knockoutStageWinners(room, "serie-c-final")[0]
        : "";
    const champion = knockoutChampionId ? teamById.get(knockoutChampionId) : orderedRows[0]?.team || null;
    const promoted = changes
      .filter((change) => change.lower === competition.standingsKey)
      .flatMap((change) => change.promoted.map(publicTeamBrief));
    const relegated = changes
      .filter((change) => change.upper === competition.standingsKey)
      .flatMap((change) => change.relegated.map(publicTeamBrief));
    return {
      id: competition.id,
      name: competition.name,
      type: competition.type,
      champion: champion ? publicTeamBrief(champion) : null,
      topFour: orderedRows.slice(0, 4).map((row) => publicTeamBrief(row.team)),
      promoted,
      relegated,
      bestAttack: orderedRows.slice().sort((a, b) => Number(b.goalsFor || 0) - Number(a.goalsFor || 0))[0]?.team?.shortName || "",
      bestDefense: orderedRows.slice().sort((a, b) => Number(a.goalsAgainst || 0) - Number(b.goalsAgainst || 0))[0]?.team?.shortName || ""
    };
  });
  const playerAwards = buildSeasonAwards(room);
  const human = humanManagers(room)[0] || null;
  const humanTeam = teamById.get(human?.teamId || human?.previousTeamId || "");
  const historyEvents = competitions
    .filter((competition) => competition.champion)
    .map((competition) => ({
      year,
      type: "champion",
      competitionId: competition.id,
      competitionName: competition.name,
      teamId: competition.champion.teamId,
      teamName: competition.champion.name
    }));

  return {
    id: `${year}-${Date.now().toString(36)}`,
    year,
    createdAt: new Date().toISOString(),
    coachName: human?.coachName || human?.managerName || "",
    team: humanTeam ? publicTeamBrief(humanTeam) : null,
    competitions,
    awards: playerAwards,
    financial: {
      prizeMoney: room.prizeMoneyPaid ? "Premiacoes aplicadas" : "Sem premiacao",
      sponsor: humanTeam ? Math.round(teamPrestige(humanTeam, room.standings?.[humanTeam.id]) * 8) : 0,
      budget: humanTeam ? Number(humanTeam.budget || 0) : 0
    },
    historyEvents
  };
}

function comparePublicStandingRows(a, b) {
  return Number(b.points || 0) - Number(a.points || 0)
    || Number(b.goalDifference || 0) - Number(a.goalDifference || 0)
    || Number(b.goalsFor || 0) - Number(a.goalsFor || 0)
    || String(a.team?.name || "").localeCompare(String(b.team?.name || ""));
}

function publicTeamBrief(team) {
  if (!team) {
    return null;
  }
  return {
    id: team.id,
    teamId: team.id,
    name: team.name,
    shortName: team.shortName,
    badgeText: team.badgeText || "",
    colors: team.colors || [],
    division: team.division || "A"
  };
}

function buildSeasonAwards(room) {
  const goals = new Map();
  const cards = new Map();
  for (const result of room.results || []) {
    for (const match of result.matches || []) {
      for (const event of match.events || []) {
        if (!event.playerId && !event.player) {
          continue;
        }
        const key = event.playerId || `${event.teamId}-${event.player}`;
        const currentGoals = goals.get(key) || { player: event.player, teamName: event.teamName, count: 0 };
        const currentCards = cards.get(key) || { player: event.player, teamName: event.teamName, count: 0 };
        if (event.type === "goal" || event.type === "penalty-goal") {
          currentGoals.count += 1;
          goals.set(key, currentGoals);
        }
        if (event.type === "yellow" || event.type === "red") {
          currentCards.count += 1;
          cards.set(key, currentCards);
        }
      }
    }
  }
  const topScorer = [...goals.values()].sort((a, b) => b.count - a.count)[0] || null;
  const mostCards = [...cards.values()].sort((a, b) => b.count - a.count)[0] || null;
  const bestPlayer = teams
    .flatMap((team) => team.squad.map((player) => ({ player, team })))
    .sort((a, b) => Number(b.player.quality || 0) - Number(a.player.quality || 0))[0];
  return {
    topScorer,
    mostCards,
    bestPlayer: bestPlayer ? { player: bestPlayer.player.name, teamName: bestPlayer.team.shortName, count: bestPlayer.player.quality } : null,
    bestGoalkeeper: bestPlayer ? { player: bestPlayer.team.squad.find((player) => player.position === "GOL")?.name || "", teamName: bestPlayer.team.shortName } : null
  };
}

function serieBPromotedTeamIds(room) {
  const rows = stageStandings(room, "serie-b-league", "B");
  return (room.competitionState?.serieB?.directPromotedTeamIds?.length
    ? room.competitionState.serieB.directPromotedTeamIds
    : rows.slice(0, 4).map((row) => row.teamId)
  ).slice(0, 4);
}

function serieBPlayoffWinners(room) {
  const seedOrder = room.competitionState?.serieB?.playoffSeedOrder || [];
  const seedRank = new Map(seedOrder.map((teamId, index) => [teamId, index]));
  const ties = new Map();
  for (const match of stageMatches(room, "serie-b-playoff")) {
    if (!match.knockoutTieId || match.homeGoals === null || match.homeGoals === undefined) {
      continue;
    }
    if (!ties.has(match.knockoutTieId)) {
      ties.set(match.knockoutTieId, { teams: new Map() });
    }
    const tie = ties.get(match.knockoutTieId);
    const home = tie.teams.get(match.homeTeamId) || { teamId: match.homeTeamId, points: 0, goalsFor: 0, goalsAgainst: 0 };
    const away = tie.teams.get(match.awayTeamId) || { teamId: match.awayTeamId, points: 0, goalsFor: 0, goalsAgainst: 0 };
    home.goalsFor += Number(match.homeGoals || 0);
    home.goalsAgainst += Number(match.awayGoals || 0);
    away.goalsFor += Number(match.awayGoals || 0);
    away.goalsAgainst += Number(match.homeGoals || 0);
    if (match.homeGoals > match.awayGoals) {
      home.points += 3;
    } else if (match.homeGoals < match.awayGoals) {
      away.points += 3;
    } else {
      home.points += 1;
      away.points += 1;
    }
    tie.teams.set(home.teamId, home);
    tie.teams.set(away.teamId, away);
  }
  return [...ties.values()].map((tie) => [...tie.teams.values()].sort((a, b) => (
    b.points - a.points
    || (b.goalsFor - b.goalsAgainst) - (a.goalsFor - a.goalsAgainst)
    || b.goalsFor - a.goalsFor
    || (seedRank.get(a.teamId) ?? 99) - (seedRank.get(b.teamId) ?? 99)
  ))[0]?.teamId).filter(Boolean);
}

function returnSeasonLoans(room) {
  for (const team of teams) {
    const loanedPlayers = team.squad.filter((player) => player.loanedFromTeamId);
    for (const player of loanedPlayers) {
      const originalTeam = teamById.get(player.loanedFromTeamId);
      if (!originalTeam) {
        continue;
      }
      team.squad = team.squad.filter((item) => item.id !== player.id);
      originalTeam.squad.push({
        ...player,
        id: player.loanOriginalId || `${originalTeam.id}-${Date.now().toString(36)}`,
        loanedFromTeamId: "",
        loanOriginalId: "",
        loanUntilRound: 0,
        salary: 0
      });
      pushLog(room, `${player.name} voltou ao ${originalTeam.shortName} apos emprestimo.`);
    }
  }
}

function awardSeasonPrizeMoney(room, grouped) {
  if (room.prizeMoneyPaid) {
    return;
  }
  for (const [division, rows] of Object.entries(grouped || {})) {
    const prizes = prizeMoneyByDivision[division] || [0.8, 0.4];
    rows.slice(0, 2).forEach((row, index) => {
      const team = row.team || teamById.get(row.teamId);
      const prize = prizes[index] || 0;
      if (!team || prize <= 0) {
        return;
      }
      team.budget = Number((Number(team.budget || 0) + prize).toFixed(2));
      pushLog(room, `${team.shortName} recebeu ${prize.toLocaleString("pt-BR")} mi de premiacao pela Serie ${division}.`);
    });
  }
  room.prizeMoneyPaid = true;
}

function generateDivisionFixtures(room) {
  const groups = groupManagersByDivision(room.managers);
  room.competitionState = buildCompetitionState(groups);
  const fixtures = [
    ...generateSupercupFixtures(room),
    ...generateStateChampionshipFixtures(room),
    ...generateRegionalFixtures(room),
    ...generateCopaDoBrasilFixtures(room),
    ...generateBrasileiraoFixtures(room, groups)
  ];
  return normalizeFixtureList(fixtures);
}

function generateBrasileiraoFixtures(room, groups = groupManagersByDivision(room.managers)) {
  const byDivision = [...groups.entries()].map(([division, slots]) => ({
    division,
    rounds: generateBaseFixturesForDivision(slots, division, room.competitionState)
  })).sort((a, b) => divisionOrderValue(a.division) - divisionOrderValue(b.division));
  const totalRounds = Math.max(...byDivision.map((item) => item.rounds.length), 0);
  const fixtures = [];
  for (let index = 0; index < totalRounds; index += 1) {
    const matches = byDivision.flatMap((item) => item.rounds[index]?.matches || []);
    if (!matches.length) {
      continue;
    }
    fixtures.push({
      round: fixtures.length + 1,
      competitionRound: index + 1,
      competitionId: "brasileirao",
      competitionName: "Brasileirao",
      familyId: "brasileirao",
      familyName: "Brasileirao",
      stage: "",
      groupId: "",
      matches
    });
  }
  return fixtures;
}

function normalizeFixtureList(fixtures = []) {
  return fixtures
    .filter((fixture) => fixture?.matches?.length)
    .map((fixture, index) => ({
      ...fixture,
      round: index + 1,
      competitionRound: fixture.competitionRound || index + 1
    }));
}

function registerCompetitionDescriptor(room, descriptor) {
  const state = room.competitionState || {};
  state.extraCompetitions = Array.isArray(state.extraCompetitions) ? state.extraCompetitions : [];
  if (!state.extraCompetitions.some((item) => item.id === descriptor.id)) {
    state.extraCompetitions.push(descriptor);
  }
}

function registerGenericCup(room, cup) {
  const state = room.competitionState || {};
  state.genericCups = state.genericCups || {};
  state.genericCups[cup.id] = {
    generatedStages: {},
    completedStages: {},
    championTeamId: "",
    ...cup
  };
  registerCompetitionDescriptor(room, {
    id: cup.id,
    name: cup.name,
    shortName: cup.shortName || cup.name,
    country: "Brasil",
    familyId: cup.familyId || cup.id,
    familyName: cup.familyName || cup.name,
    type: "cup",
    teamIds: Array.isArray(cup.teamIds) ? [...cup.teamIds] : [],
    stages: Array.isArray(cup.stages) ? [...cup.stages] : [],
    stageEntrants: cup.stageEntrants || {},
    regulation: {
      classificationMode: "knockout",
      notes: cup.notes || ["Mata-mata"]
    }
  });
  return state.genericCups[cup.id];
}

function fixtureFromMatches(matches, metadata = {}) {
  if (!matches.length) {
    return null;
  }
  return {
    round: 0,
    competitionRound: metadata.competitionRound || 1,
    competitionId: metadata.competitionId || matches[0]?.competitionId || "",
    competitionName: metadata.competitionName || competitionNameForMatch(matches[0] || {}),
    familyId: metadata.familyId || competitionFamilyForMatch({ ...matches[0], competitionId: metadata.competitionId || matches[0]?.competitionId }).familyId,
    familyName: metadata.familyName || competitionFamilyForMatch({ ...matches[0], competitionId: metadata.competitionId || matches[0]?.competitionId }).familyName,
    stage: metadata.stage || matches[0]?.stage || "",
    groupId: metadata.groupId || matches[0]?.groupId || "",
    matches: matches.map((match) => ({
      ...match,
      competitionId: match.competitionId || metadata.competitionId || "",
      competitionName: match.competitionName || metadata.matchCompetitionName || metadata.competitionName || "",
      familyId: match.familyId || metadata.familyId || "",
      familyName: match.familyName || metadata.familyName || "",
      stage: match.stage || metadata.stage || "",
      groupId: match.groupId || metadata.groupId || "",
      division: match.division || metadata.division || "",
      stateLevel: match.stateLevel || metadata.stateLevel || "",
      stateUf: match.stateUf || metadata.stateUf || "",
      homeGoals: match.homeGoals ?? null,
      awayGoals: match.awayGoals ?? null,
      report: match.report || ""
    }))
  };
}

function annotateRoundRobinRounds(rounds, metadata = {}) {
  return rounds.map((round) => ({
    ...round,
    matches: (round.matches || []).map((match) => ({
      ...match,
      competitionId: metadata.competitionId || match.competitionId || "",
      competitionName: metadata.competitionName || "",
      familyId: metadata.familyId || "",
      familyName: metadata.familyName || "",
      stage: metadata.stage || match.stage || "",
      groupId: metadata.groupId || match.groupId || "",
      division: metadata.division || match.division || "",
      stateLevel: metadata.stateLevel || match.stateLevel || "",
      stateUf: metadata.stateUf || match.stateUf || ""
    }))
  }));
}

function teamIdsByUf(uf) {
  return teams
    .filter((team) => team.country === "Brasil" && team.uf === uf)
    .sort((a, b) => teamStrengthValue(b) - teamStrengthValue(a) || a.name.localeCompare(b.name))
    .map((team) => team.id);
}

function uniqueTeamIds(ids = []) {
  return [...new Set(ids.filter((id) => id && teamById.has(id)))];
}

function activeQualificationState(room) {
  if (!room?.qualificationState) {
    return null;
  }
  const seasonYear = Number(room.settings?.seasonStart || room.seasonYear || 2026);
  return Number(room.qualificationState.seasonYear || 0) === seasonYear ? room.qualificationState : null;
}

function normalizeQualificationState(state, seasonYear = 2026) {
  if (!state || typeof state !== "object") {
    return null;
  }
  const normalized = {
    ...state,
    seasonYear: Number(state.seasonYear || seasonYear),
    stateSeries: state.stateSeries && typeof state.stateSeries === "object" ? state.stateSeries : {},
    serieDTeamIds: uniqueTeamIds(state.serieDTeamIds || []),
    copaBrasil: state.copaBrasil && typeof state.copaBrasil === "object" ? state.copaBrasil : null,
    copaNordesteTeamIds: uniqueTeamIds(state.copaNordesteTeamIds || []),
    copaVerdeTeamIds: uniqueTeamIds(state.copaVerdeTeamIds || []),
    supercopaTeamIds: uniqueTeamIds(state.supercopaTeamIds || []),
    champions: state.champions && typeof state.champions === "object" ? state.champions : {}
  };
  if (normalized.copaBrasil) {
    normalized.copaBrasil = normalizeCopaBrasilQualification(normalized.copaBrasil);
  }
  return normalized;
}

function normalizeCopaBrasilQualification(qualification = {}) {
  return {
    participants: uniqueTeamIds(qualification.participants || []),
    firstStageTeamIds: uniqueTeamIds(qualification.firstStageTeamIds || []),
    secondStageEntrants: uniqueTeamIds(qualification.secondStageEntrants || []),
    thirdStageEntrants: uniqueTeamIds(qualification.thirdStageEntrants || []),
    fifthStageEntrants: uniqueTeamIds(qualification.fifthStageEntrants || []),
    stateQualifierTeamIds: uniqueTeamIds(qualification.stateQualifierTeamIds || []),
    specialEntrants: uniqueTeamIds(qualification.specialEntrants || [])
  };
}

function defaultStateSeriesForUf(uf, format) {
  const orderedTeamIds = teamIdsByUf(uf);
  if (orderedTeamIds.length < 2) {
    return { A: orderedTeamIds, B: [] };
  }
  const hasPlayableSecondDivision = Boolean(format.secondDivision) && orderedTeamIds.length >= 6 && Number(format.serieBClubs || 0) > 0;
  const realTopSize = Math.max(2, Number(format.serieAClubs || 8));
  const fallbackTopSize = Math.max(4, Math.ceil(orderedTeamIds.length * 0.65));
  const topSize = hasPlayableSecondDivision
    ? clamp(Math.min(realTopSize, fallbackTopSize), 2, orderedTeamIds.length - 2)
    : Math.min(orderedTeamIds.length, realTopSize);
  return {
    A: orderedTeamIds.slice(0, topSize),
    B: format.secondDivision && Number(format.serieBClubs || 0) > 0
      ? orderedTeamIds.slice(topSize, topSize + Number(format.serieBClubs || 0))
      : []
  };
}

function stateSeriesTeamIds(room, uf, format, level = "A") {
  const normalizedLevel = String(level || "A").toUpperCase();
  const active = activeQualificationState(room);
  const saved = active?.stateSeries?.[uf]?.[normalizedLevel];
  if (Array.isArray(saved) && saved.length) {
    return uniqueTeamIds(saved);
  }
  return defaultStateSeriesForUf(uf, format)[normalizedLevel] || [];
}

function rankedTeamIds(ids = []) {
  return uniqueTeamIds(ids).sort((a, b) => {
    const left = teamById.get(a);
    const right = teamById.get(b);
    return teamStrengthValue(right) - teamStrengthValue(left) || String(left?.name || "").localeCompare(String(right?.name || ""));
  });
}

function nationalTeamIdsByDivision(division) {
  return teams
    .filter((team) => !team.stateOnly && (team.division || "A") === division)
    .sort((a, b) => teamStrengthValue(b) - teamStrengthValue(a) || a.name.localeCompare(b.name))
    .map((team) => team.id);
}

function stateQualifierTeamIds(room, uf, count, options = {}) {
  const format = stateChampionshipFormats[uf];
  if (!format || count <= 0) {
    return [];
  }
  const level = options.level || "A";
  const stage = `estadual-${uf.toLowerCase()}-${String(level).toLowerCase()}-fase`;
  const stateIds = stateSeriesTeamIds(room, uf, format, level);
  const playedRows = stageStandings(room, stage, "", stateIds)
    .filter((row) => Number(row.played || 0) > 0)
    .map((row) => row.teamId);
  const ordered = playedRows.length ? playedRows : stateIds;
  const allowed = options.allowNational === false
    ? ordered.filter((teamId) => {
      const team = teamById.get(teamId);
      return team && (team.stateOnly || (team.division || "D") === "D");
    })
    : ordered;
  return uniqueTeamIds(allowed).slice(0, count);
}

function stateQualifiersByQuota(room, slotMap, options = {}) {
  const ids = [];
  for (const uf of federationRankingUfs2026) {
    const count = Number(slotMap.get(uf) || 0);
    ids.push(...stateQualifierTeamIds(room, uf, count, options));
  }
  return uniqueTeamIds(ids);
}

function copaNordesteParticipantIds(room) {
  const active = activeQualificationState(room);
  if (active?.copaNordesteTeamIds?.length) {
    return uniqueTeamIds(active.copaNordesteTeamIds).slice(0, COPA_NORDESTE_TEAM_COUNT);
  }
  const byState = [];
  for (const uf of [...northeastUfs]) {
    byState.push(...stateQualifierTeamIds(room, uf, 2));
  }
  const fallback = teams
    .filter((team) => northeastUfs.has(team.uf))
    .sort((a, b) => teamStrengthValue(b) - teamStrengthValue(a) || a.name.localeCompare(b.name))
    .map((team) => team.id);
  return uniqueTeamIds([...byState, ...fallback]).slice(0, COPA_NORDESTE_TEAM_COUNT);
}

function copaVerdeParticipantIds(room) {
  const active = activeQualificationState(room);
  if (active?.copaVerdeTeamIds?.length) {
    return uniqueTeamIds(active.copaVerdeTeamIds).slice(0, COPA_VERDE_TEAM_COUNT);
  }
  const byState = [];
  for (const uf of [...copaVerdeUfs]) {
    byState.push(...stateQualifierTeamIds(room, uf, 2));
  }
  const fallback = teams
    .filter((team) => copaVerdeUfs.has(team.uf))
    .sort((a, b) => teamStrengthValue(b) - teamStrengthValue(a) || a.name.localeCompare(b.name))
    .map((team) => team.id);
  return uniqueTeamIds([...byState, ...fallback]).slice(0, COPA_VERDE_TEAM_COUNT);
}

function supercopaParticipantIds(room) {
  const active = activeQualificationState(room);
  if (active?.supercopaTeamIds?.length >= 2) {
    return uniqueTeamIds(active.supercopaTeamIds).slice(0, 2);
  }
  return nationalTeamIdsByDivision("A").slice(0, 2);
}

function copaBrasilQualificationForRoom(room) {
  const active = activeQualificationState(room);
  if (active?.copaBrasil?.participants?.length) {
    return active.copaBrasil;
  }
  const serieAIds = nationalTeamIdsByDivision("A").slice(0, 20);
  const specialEntrants = uniqueTeamIds([
    ...nationalTeamIdsByDivision("C").slice(0, 1),
    ...nationalTeamIdsByDivision("D").slice(0, 1),
    ...copaNordesteParticipantIds(room).slice(0, 1),
    ...copaVerdeParticipantIds(room).slice(0, 1)
  ]).filter((teamId) => !serieAIds.includes(teamId)).slice(0, COPA_BRASIL_SPECIAL_ENTRANTS);
  const stateQualifierTeamIds = stateQualifiersByQuota(room, copaBrasilFederationSlots2026);
  return buildCopaBrasilStages({
    serieAIds,
    specialEntrants,
    stateQualifierTeamIds
  });
}

function buildCopaBrasilStages({ serieAIds = [], specialEntrants = [], stateQualifierTeamIds = [] } = {}) {
  const serieA = uniqueTeamIds(serieAIds).slice(0, 20);
  const special = uniqueTeamIds(specialEntrants).filter((teamId) => !serieA.includes(teamId)).slice(0, COPA_BRASIL_SPECIAL_ENTRANTS);
  const fallback = teams
    .filter((team) => team.country === "Brasil")
    .sort((a, b) => teamStrengthValue(b) - teamStrengthValue(a) || a.name.localeCompare(b.name))
    .map((team) => team.id);
  const stateQualifiers = uniqueTeamIds([...stateQualifierTeamIds, ...fallback])
    .filter((teamId) => !serieA.includes(teamId) && !special.includes(teamId))
    .slice(0, Math.max(0, COPA_BRASIL_TARGET_TEAMS - serieA.length - special.length));
  const orderedState = rankedTeamIds(stateQualifiers).reverse();
  const firstStageTeamIds = orderedState.slice(0, 28);
  const secondStageEntrants = rankedTeamIds(orderedState.slice(28)).slice(0, 74);
  return normalizeCopaBrasilQualification({
    participants: uniqueTeamIds([...firstStageTeamIds, ...secondStageEntrants, ...special, ...serieA]),
    firstStageTeamIds,
    secondStageEntrants,
    thirdStageEntrants: special,
    fifthStageEntrants: serieA,
    stateQualifierTeamIds: stateQualifiers,
    specialEntrants: special
  });
}

function slotsForTeamIds(room, teamIds = []) {
  return teamIds.map((teamId) => slotFromTeamId(room, teamId)).filter(Boolean);
}

function generateStateChampionshipFixtures(room) {
  const perRound = [];
  const state = room.competitionState || {};
  state.stateChampionships = [];
  for (const [uf, format] of Object.entries(stateChampionshipFormats)) {
    const serieAIds = stateSeriesTeamIds(room, uf, format, "A");
    const serieBIds = stateSeriesTeamIds(room, uf, format, "B");
    if (serieAIds.length < 2 && serieBIds.length < 2) {
      continue;
    }
    const series = [
      { level: "A", ids: serieAIds, label: format.topDivision || "Serie A", relegationSpots: format.relegated || 1 },
      { level: "B", ids: serieBIds, label: format.secondDivision || "Serie B", promotionSpots: Math.min(2, Math.max(1, Number(format.relegated || 2))) }
    ].filter((item) => item.ids.length >= 2);

    for (const serie of series) {
      const competitionId = `estadual-${uf.toLowerCase()}-${serie.level.toLowerCase()}`;
      const stage = `${competitionId}-fase`;
      const competitionName = `${format.name} ${serie.label}`;
      const rounds = annotateRoundRobinRounds(generateRoundRobinFixtures(slotsForTeamIds(room, serie.ids), serie.level, {
        doubleRoundRobin: false,
        stage,
        competitionId,
        competitionName,
        familyId: "estaduais",
        familyName: "Estaduais",
        stateLevel: serie.level,
        stateUf: uf
      }), {
        competitionId,
        competitionName,
        familyId: "estaduais",
        familyName: "Estaduais",
        stage,
        division: serie.level,
        stateLevel: serie.level,
        stateUf: uf
      });
      state.stateChampionships.push({ id: competitionId, stage, teamIds: serie.ids, uf, level: serie.level });
      registerCompetitionDescriptor(room, {
        id: competitionId,
        name: competitionName,
        shortName: `${format.name} ${serie.level}`,
        country: "Brasil",
        familyId: "estaduais",
        familyName: "Estaduais",
        type: "group-knockout",
        stage,
        teamIds: serie.ids,
        regulation: {
          classificationMode: "group-knockout",
          promotionSpots: Number(serie.promotionSpots || 0),
          relegationSpots: Number(serie.relegationSpots || 0),
          notes: [`${Number(format.qualifiers || 4)} melhores avancam`, serie.level === "A" && format.secondDivision ? `${format.relegated || 1} caem` : serie.level === "B" ? `${serie.promotionSpots || 1} sobem` : "Formato estadual"]
        }
      });
      rounds.forEach((round, index) => {
        perRound[index] = perRound[index] || [];
        perRound[index].push(...round.matches);
      });
    }
  }

  return perRound.map((matches, index) => fixtureFromMatches(matches || [], {
    competitionId: "estaduais",
    competitionName: "Estaduais",
    familyId: "estaduais",
    familyName: "Estaduais",
    competitionRound: index + 1,
    stage: "estaduais-fase"
  })).filter(Boolean);
}

function generateRegionalFixtures(room) {
  const fixtures = [];
  fixtures.push(...generateCopaNordesteFixtures(room));
  fixtures.push(...generateCopaVerdeFixtures(room));
  return fixtures;
}

function generateCopaNordesteFixtures(room) {
  const teamIds = copaNordesteParticipantIds(room);
  if (teamIds.length < 4) {
    return [];
  }
  const groups = groupSlots(teamIds, Math.ceil(teamIds.length / COPA_NORDESTE_GROUP_COUNT)).map((ids, index) => ({
    id: `NE${index + 1}`,
    name: `Grupo ${index + 1}`,
    teamIds: ids
  }));
  const rounds = mergeRoundCollections(groups.map((group) => annotateRoundRobinRounds(generateRoundRobinFixtures(slotsForTeamIds(room, group.teamIds), "", {
    doubleRoundRobin: false,
    stage: "copa-nordeste-group",
    competitionId: "copa-nordeste",
    groupId: group.id
  }), {
    competitionId: "copa-nordeste",
    competitionName: "Copa do Nordeste",
    familyId: "regionais",
    familyName: "Regionais",
    stage: "copa-nordeste-group",
    groupId: group.id
  })));
  room.competitionState.copaNordeste = { groups, generatedStages: {}, championTeamId: "" };
  registerCompetitionDescriptor(room, {
    id: "copa-nordeste",
    name: "Copa do Nordeste",
    shortName: "Nordeste",
    country: "Brasil",
    familyId: "regionais",
    familyName: "Regionais",
    type: "group-knockout",
    stage: "copa-nordeste-group",
    groups,
    teamIds,
    stages: ["copa-nordeste-qf", "copa-nordeste-sf", "copa-nordeste-final"],
    regulation: {
      classificationMode: "group-knockout",
      notes: ["20 clubes por vagas estaduais/ranking", "4 grupos", "2 melhores de cada grupo avancam ao mata-mata"]
    }
  });
  return rounds.map((round) => fixtureFromMatches(round.matches || [], {
    competitionId: "copa-nordeste",
    competitionName: "Copa do Nordeste",
    familyId: "regionais",
    familyName: "Regionais",
    competitionRound: round.round,
    stage: "copa-nordeste-group"
  })).filter(Boolean);
}

function generateCopaVerdeFixtures(room) {
  const teamIds = copaVerdeParticipantIds(room);
  if (teamIds.length < 4) {
    return [];
  }
  const groups = groupSlots(teamIds, Math.ceil(teamIds.length / COPA_VERDE_GROUP_COUNT)).map((ids, index) => ({
    id: `CV${index + 1}`,
    name: `Grupo ${index + 1}`,
    teamIds: ids
  }));
  const rounds = mergeRoundCollections(groups.map((group) => annotateRoundRobinRounds(generateRoundRobinFixtures(slotsForTeamIds(room, group.teamIds), "", {
    doubleRoundRobin: false,
    stage: "copa-verde-group",
    competitionId: "copa-verde",
    groupId: group.id
  }), {
    competitionId: "copa-verde",
    competitionName: "Copa Verde",
    familyId: "regionais",
    familyName: "Regionais",
    stage: "copa-verde-group",
    groupId: group.id
  })));
  room.competitionState.copaVerde = { groups, generatedStages: {}, championTeamId: "" };
  registerCompetitionDescriptor(room, {
    id: "copa-verde",
    name: "Copa Verde",
    shortName: "Copa Verde",
    country: "Brasil",
    familyId: "regionais",
    familyName: "Regionais",
    type: "group-knockout",
    stage: "copa-verde-group",
    groups,
    teamIds,
    stages: ["copa-verde-r16", "copa-verde-qf", "copa-verde-sf", "copa-verde-final"],
    regulation: {
      classificationMode: "group-knockout",
      notes: ["24 clubes por vagas estaduais/ranking regional", "4 grupos", "4 melhores de cada grupo avancam ao mata-mata"]
    }
  });
  return rounds.map((round) => fixtureFromMatches(round.matches || [], {
    competitionId: "copa-verde",
    competitionName: "Copa Verde",
    familyId: "regionais",
    familyName: "Regionais",
    competitionRound: round.round,
    stage: "copa-verde-group"
  })).filter(Boolean);
}

function generateCopaDoBrasilFixtures(room) {
  const qualification = copaBrasilQualificationForRoom(room);
  return generateInitialGenericCupFixture(room, {
    id: "copa-brasil",
    name: "Copa do Brasil",
    shortName: "Copa do Brasil",
    familyId: "copa-brasil",
    familyName: "Copa do Brasil",
    stages: ["copa-brasil-r1", "copa-brasil-r2", "copa-brasil-r3", "copa-brasil-r4", "copa-brasil-r5", "copa-brasil-r16", "copa-brasil-qf", "copa-brasil-sf", "copa-brasil-final"],
    notes: ["126 clubes", "Série A entra na 5a fase", "Vagas por estaduais, regionais, Série C e Série D"],
    teamIds: qualification.participants,
    stageEntrants: {
      "copa-brasil-r1": qualification.firstStageTeamIds,
      "copa-brasil-r2": qualification.secondStageEntrants,
      "copa-brasil-r3": qualification.thirdStageEntrants,
      "copa-brasil-r5": qualification.fifthStageEntrants
    }
  });
}

function generateSupercupFixtures(room) {
  const teamIds = supercopaParticipantIds(room);
  return generateInitialGenericCupFixture(room, {
    id: "supercopa-brasil",
    name: "Supercopa do Brasil",
    shortName: "Supercopa",
    familyId: "supercopa-brasil",
    familyName: "Supercopa do Brasil",
    stages: ["supercopa-brasil-final"],
    notes: ["Final unica"],
    teamIds
  });
}

function generateInitialGenericCupFixture(room, cup) {
  if (!Array.isArray(cup.teamIds) || cup.teamIds.length < 2) {
    return [];
  }
  const registered = registerGenericCup(room, cup);
  const stage = cup.stages[0];
  const stageTeamIds = uniqueTeamIds(cup.stageEntrants?.[stage] || cup.initialTeamIds || cup.teamIds);
  registered.generatedStages[stage] = { startRound: 1, teamIds: [...stageTeamIds] };
  const fixture = genericCupStageFixture(room, registered, stage, stageTeamIds, 1);
  return fixture ? [fixture] : [];
}

function genericCupStageFixture(room, cup, stage, teamIds, competitionRound = 1) {
  const pairings = pairKnockoutTeams(teamIds);
  const matches = [];
  pairings.forEach(([seededTeamId, challengerTeamId], index) => {
    const seededSlot = slotFromTeamId(room, seededTeamId);
    const challengerSlot = slotFromTeamId(room, challengerTeamId);
    if (!seededSlot || !challengerSlot) {
      return;
    }
    matches.push(genericKnockoutMatch(challengerSlot, seededSlot, cup, stage, `${stage}-${index + 1}`));
  });
  return fixtureFromMatches(matches, {
    competitionId: cup.id,
    competitionName: cup.name,
    familyId: cup.familyId || cup.id,
    familyName: cup.familyName || cup.name,
    competitionRound,
    stage
  });
}

function genericKnockoutMatch(homeSlot, awaySlot, cup, stage, tieId) {
  return {
    homeManagerId: homeSlot.managerId,
    awayManagerId: awaySlot.managerId,
    homeTeamId: homeSlot.teamId,
    awayTeamId: awaySlot.teamId,
    division: "",
    competitionId: cup.id,
    competitionName: cup.name,
    familyId: cup.familyId || cup.id,
    familyName: cup.familyName || cup.name,
    stage,
    groupId: "",
    knockoutTieId: tieId,
    knockoutLeg: 1,
    homeGoals: null,
    awayGoals: null,
    report: ""
  };
}

function needsBrasileiraoFixtureRegroup(room) {
  const fixtures = Array.isArray(room.fixtures) ? room.fixtures : [];
  if (!fixtures.length || Number(room.currentRound || 1) > 1 || (room.results || []).length) {
    return false;
  }
  const firstIds = fixtures.slice(0, 6).map((fixture) => String(fixture.competitionId || fixture.matches?.[0]?.competitionId || ""));
  return firstIds.some((id) => id.startsWith("brasileirao-")) && !firstIds.includes("brasileirao");
}

function needsSerieDGroupUpgrade(room) {
  const groupCount = room.competitionState?.serieD?.groups?.length || 0;
  if (groupCount >= serieDGroupTeamIds2026.length) {
    return false;
  }
  const hasPlayedSerieD = (room.results || []).some((result) => (
    (result.matches || []).some((match) => match.division === "D" || match.competitionId === "brasileirao-d")
  ));
  if (hasPlayedSerieD || Number(room.currentRound || 0) > 1) {
    return false;
  }
  const dTeamsInRoom = groupManagersByDivision(room.managers).get("D") || [];
  return dTeamsInRoom.length >= SERIE_D_GROUP_SIZE;
}

function buildCompetitionState(groups) {
  const state = {
    serieB: {
      playoffsGenerated: false,
      directPromotedTeamIds: [],
      playoffSeedOrder: []
    },
    serieC: {
      phase2Generated: false,
      finalGenerated: false,
      phase2Groups: []
    },
    serieD: {
      groups: [],
      generatedStages: {}
    },
    stateChampionships: [],
    copaNordeste: { groups: [] },
    copaVerde: { groups: [] },
    genericCups: {},
    extraCompetitions: []
  };

  const serieDSlots = groups.get("D") || [];
  const slotByTeamId = new Map(serieDSlots.map((slot) => [slot.teamId, slot]));
  const realGroups = serieDGroupTeamIds2026
    .map((group) => ({
      id: group.id,
      name: group.name,
      teamIds: group.teamIds.filter((teamId) => slotByTeamId.has(teamId))
    }))
    .filter((group) => group.teamIds.length > 0);
  const assignedSerieDIds = new Set(realGroups.flatMap((group) => group.teamIds));
  const unassignedSerieDIds = serieDSlots
    .map((slot) => slot.teamId)
    .filter((teamId) => !assignedSerieDIds.has(teamId));
  for (const teamId of unassignedSerieDIds) {
    let target = realGroups
      .filter((group) => group.teamIds.length < SERIE_D_GROUP_SIZE)
      .sort((a, b) => a.teamIds.length - b.teamIds.length || a.id.localeCompare(b.id))[0];
    if (!target) {
      target = { id: `DX${realGroups.length + 1}`, name: `Grupo extra ${realGroups.length + 1}`, teamIds: [] };
      realGroups.push(target);
    }
    target.teamIds.push(teamId);
  }
  state.serieD.groups = realGroups.length
    ? realGroups
    : groupSlots(serieDSlots, SERIE_D_GROUP_SIZE).map((slots, index) => ({
      id: `D${index + 1}`,
      name: `Grupo ${index + 1}`,
      teamIds: slots.map((slot) => slot.teamId)
    }));
  return state;
}

function competitionNameForMatch(match = {}) {
  if (match.competitionName) {
    return match.competitionName;
  }
  const competitionId = String(match.competitionId || "");
  if (competitionId === "copa-brasil") return "Copa do Brasil";
  if (competitionId === "copa-verde") return "Copa Verde";
  if (competitionId === "copa-nordeste") return "Copa do Nordeste";
  if (competitionId === "supercopa-brasil") return "Supercopa do Brasil";
  if (competitionId.startsWith("estadual-")) {
    const parts = competitionId.match(/^estadual-([a-z]{2})-([ab])$/i);
    if (parts) {
      const format = stateChampionshipFormats[parts[1].toUpperCase()];
      const level = parts[2].toUpperCase();
      const label = level === "A"
        ? (format?.topDivision || "Serie A")
        : (format?.secondDivision || "Serie B");
      return format ? `${format.name} ${label}` : `Estadual Serie ${level}`;
    }
    return "Estadual";
  }
  const division = match.division || "A";
  const base = `Brasileirao Serie ${division}`;
  if (match.stage && knockoutStageLabels[match.stage]) {
    return `${base} - ${knockoutStageLabels[match.stage]}`;
  }
  return base;
}

function fixtureTitleForRoom(fixture, fallbackRound = 1) {
  if (!fixture) {
    return `rodada ${fallbackRound}`;
  }
  const firstMatch = fixture.matches?.[0] || {};
  const stage = knockoutStageLabels[firstMatch.stage || fixture.stage] || "";
  const round = stage || `${fixture.competitionRound || fixture.round || fallbackRound}a rodada`;
  const name = competitionNameForMatch(firstMatch) || fixture.competitionName || fixture.familyName || "Competicao";
  return `${name} - ${round}`;
}

function competitionFamilyForMatch(match = {}) {
  const competitionId = String(match.competitionId || "");
  if (competitionId === "brasileirao" || competitionId.startsWith("brasileirao-")) {
    return { familyId: "brasileirao", familyName: "Brasileirao" };
  }
  if (competitionId === "estaduais" || competitionId.startsWith("estadual-")) {
    return { familyId: "estaduais", familyName: "Estaduais" };
  }
  if (competitionId === "copa-nordeste" || competitionId === "copa-verde") {
    return { familyId: "regionais", familyName: "Regionais" };
  }
  if (competitionId === "copa-brasil") {
    return { familyId: "copa-brasil", familyName: "Copa do Brasil" };
  }
  if (competitionId === "supercopa-brasil") {
    return { familyId: "supercopa-brasil", familyName: "Supercopa do Brasil" };
  }
  return {
    familyId: competitionId || "",
    familyName: competitionNameForMatch(match)
  };
}

function generateBaseFixturesForDivision(slots, division = "A", competitionState = {}) {
  const normalized = String(division).toUpperCase();
  if (normalized === "C") {
    return generateRoundRobinFixtures(slots, division, {
      doubleRoundRobin: false,
      stage: "serie-c-first",
      competitionId: "brasileirao-c"
    });
  }

  if (normalized === "D") {
    const groups = competitionState.serieD?.groups?.length
      ? competitionState.serieD.groups
      : groupSlots(slots, SERIE_D_GROUP_SIZE).map((groupSlotsList, index) => ({ id: `D${index + 1}`, teamIds: groupSlotsList.map((slot) => slot.teamId) }));
    return mergeRoundCollections(groups.map((group) => {
      const groupSlotsList = slots.filter((slot) => group.teamIds.includes(slot.teamId));
      return generateRoundRobinFixtures(groupSlotsList, division, {
        doubleRoundRobin: true,
        stage: "serie-d-group",
        competitionId: "brasileirao-d",
        groupId: group.id
      });
    }));
  }

  return generateRoundRobinFixtures(slots, division, {
    doubleRoundRobin: true,
    stage: `serie-${normalized.toLowerCase()}-league`,
    competitionId: `brasileirao-${normalized.toLowerCase()}`
  });
}

function generateRoundRobinFixtures(inputSlots, division = "A", options = {}) {
  const slots = [...inputSlots];

  if (slots.length % 2 === 1) {
    slots.push(null);
  }

  const half = slots.length / 2;
  const rounds = [];
  let rotation = [...slots];

  for (let roundIndex = 0; roundIndex < slots.length - 1; roundIndex += 1) {
    const matches = [];
    for (let index = 0; index < half; index += 1) {
      const left = rotation[index];
      const right = rotation[rotation.length - 1 - index];
      if (!left || !right) {
        continue;
      }

      const invert = roundIndex % 2 === 1;
      matches.push({
        homeManagerId: invert ? right.managerId : left.managerId,
        awayManagerId: invert ? left.managerId : right.managerId,
        homeTeamId: invert ? right.teamId : left.teamId,
        awayTeamId: invert ? left.teamId : right.teamId,
        division,
        competitionId: options.competitionId || `brasileirao-${String(division).toLowerCase()}`,
        competitionName: options.competitionName || "",
        familyId: options.familyId || "",
        familyName: options.familyName || "",
        stage: options.stage || "league",
        groupId: options.groupId || "",
        stateLevel: options.stateLevel || "",
        stateUf: options.stateUf || "",
        homeGoals: null,
        awayGoals: null,
        report: ""
      });
    }

    rounds.push({ round: roundIndex + 1, matches });
    rotation = [rotation[0], rotation[rotation.length - 1], ...rotation.slice(1, rotation.length - 1)];
  }

  const reverseRounds = rounds.map((round) => ({
    round: round.round + rounds.length,
    matches: round.matches.map((match) => ({
      homeManagerId: match.awayManagerId,
      awayManagerId: match.homeManagerId,
      homeTeamId: match.awayTeamId,
      awayTeamId: match.homeTeamId,
      division: match.division,
      competitionId: match.competitionId,
      competitionName: match.competitionName || "",
      familyId: match.familyId || "",
      familyName: match.familyName || "",
      stage: match.stage,
      groupId: match.groupId || "",
      stateLevel: match.stateLevel || "",
      stateUf: match.stateUf || "",
      homeGoals: null,
      awayGoals: null,
      report: ""
    }))
  }));

  return options.doubleRoundRobin === false ? rounds : [...rounds, ...reverseRounds];
}

function groupSlots(slots, size) {
  const groups = [];
  for (let index = 0; index < slots.length; index += size) {
    groups.push(slots.slice(index, index + size));
  }
  return groups;
}

function mergeRoundCollections(collections) {
  const totalRounds = Math.max(...collections.map((rounds) => rounds.length), 0);
  return Array.from({ length: totalRounds }, (_, index) => ({
    round: index + 1,
    matches: collections.flatMap((rounds) => rounds[index]?.matches || [])
  }));
}

function ensureCompetitionProgression(room) {
  if (!room.competitionState) {
    room.competitionState = buildCompetitionState(groupManagersByDivision(room.managers));
  }
  ensureSerieBProgression(room);
  ensureSerieCProgression(room);
  ensureSerieDProgression(room);
  ensureRegionalGroupCupProgression(room);
  ensureGenericCupProgression(room);
}

function groupManagersByDivision(managers) {
  const groups = new Map();
  for (const manager of managers || []) {
    if (!manager.teamId) {
      continue;
    }
    const team = teamById.get(manager.teamId);
    if (team?.stateOnly) {
      continue;
    }
    const division = team?.division || "A";
    if (!groups.has(division)) {
      groups.set(division, []);
    }
    groups.get(division).push({ managerId: manager.id, teamId: manager.teamId });
  }
  return groups;
}

function ensureSerieBProgression(room) {
  const state = room.competitionState?.serieB;
  if (!state) {
    return;
  }
  if (stageCompleted(room, "serie-b-league")) {
    state.directPromotedTeamIds = stageStandings(room, "serie-b-league", "B").slice(0, 4).map((row) => row.teamId);
  }
}

function ensureSerieCProgression(room) {
  const state = room.competitionState?.serieC;
  if (!state) {
    return;
  }

  if (!state.phase2Generated && room.currentRound > SERIE_C_FIRST_PHASE_ROUNDS && stageCompleted(room, "serie-c-first")) {
    const rows = stageStandings(room, "serie-c-first", "C");
    const qualified = rows.slice(0, 8).map((row) => row.teamId);
    if (qualified.length >= 8) {
      const groups = [
        [qualified[0], qualified[3], qualified[4], qualified[7]],
        [qualified[1], qualified[2], qualified[5], qualified[6]]
      ];
      state.phase2Groups = groups.map((teamIds, index) => ({ id: `C${index + 1}`, teamIds }));
      const phaseRounds = mergeRoundCollections(state.phase2Groups.map((group) => {
        const slots = group.teamIds.map((teamId) => slotFromTeamId(room, teamId)).filter(Boolean);
        return generateRoundRobinFixtures(slots, "C", {
          doubleRoundRobin: true,
          stage: "serie-c-phase2",
          competitionId: "brasileirao-c",
          groupId: group.id
        });
      }));
      appendRoundCollection(room, room.currentRound, phaseRounds);
      state.phase2Generated = true;
      pushLog(room, "Serie C avancou para os quadrangulares de acesso.");
    }
  }

  if (state.phase2Generated && !state.finalGenerated && stageCompleted(room, "serie-c-phase2")) {
    const groupRows = (state.phase2Groups || []).map((group) => stageStandings(room, "serie-c-phase2", "C", group.teamIds));
    const promoted = groupRows.flatMap((rows) => rows.slice(0, 2).map((row) => row.teamId));
    state.promotedTeamIds = promoted;
    const finalists = groupRows.map((rows) => rows[0]?.teamId).filter(Boolean);
    if (finalists.length === 2) {
      appendKnockoutStage(room, "serie-c-final", finalists, room.currentRound, "C");
      state.finalGenerated = true;
      pushLog(room, "Serie C definiu os quatro acessos e abriu a final.");
    } else {
      state.finalGenerated = true;
    }
  }
}

function ensureSerieDProgression(room) {
  const state = room.competitionState?.serieD;
  if (!state) {
    return;
  }
  state.generatedStages = state.generatedStages || {};
  state.promotedTeamIds = Array.isArray(state.promotedTeamIds) ? state.promotedTeamIds : [];

  if (!Object.keys(state.generatedStages).length && room.currentRound > SERIE_D_GROUP_ROUNDS && stageCompleted(room, "serie-d-group")) {
    const qualifyingRows = (state.groups || []).flatMap((group) => (
      stageStandings(room, "serie-d-group", "D", group.teamIds).slice(0, 4)
    )).sort(compareStandingsRows);
    const bracketSize = largestPowerOfTwoAtMost(qualifyingRows.length);
    const qualifiers = qualifyingRows.slice(0, bracketSize).map((row) => row.teamId);
    const firstStage = initialSerieDStage(qualifiers.length);
    if (firstStage && qualifiers.length >= 4) {
      appendSerieDKnockoutStage(room, firstStage, qualifiers, room.currentRound);
      pushLog(room, `Serie D avancou para ${knockoutStageLabels[firstStage] || "mata-mata"}.`);
    }
  }

  const order = ["serie-d-r64", "serie-d-r32", "serie-d-r16", "serie-d-qf", "serie-d-sf", "serie-d-final"];
  for (const stage of order) {
    const info = state.generatedStages[stage];
    if (!info || !stageCompleted(room, stage)) {
      continue;
    }
    const winners = knockoutStageWinners(room, stage);
    const losers = knockoutStageLosers(room, stage);

    if (stage === "serie-d-qf") {
      addPromotedTeams(state, winners);
      if (SERIE_D_PROMOTED > 4 && !state.generatedStages["serie-d-access-playoff"] && losers.length >= 2) {
        appendSerieDKnockoutStage(room, "serie-d-access-playoff", losers, room.currentRound);
      }
      if (!state.generatedStages["serie-d-sf"] && winners.length >= 2) {
        appendSerieDKnockoutStage(room, "serie-d-sf", winners, room.currentRound);
      }
      continue;
    }

    if (stage === "serie-d-sf") {
      if (!state.generatedStages["serie-d-final"] && winners.length >= 2) {
        appendSerieDKnockoutStage(room, "serie-d-final", winners, room.currentRound);
      }
      continue;
    }

    const nextStage = nextSerieDStage(stage);
    if (nextStage && !state.generatedStages[nextStage] && winners.length >= 2) {
      appendSerieDKnockoutStage(room, nextStage, winners, room.currentRound);
    }
  }

  const playoff = state.generatedStages["serie-d-access-playoff"];
  if (playoff && stageCompleted(room, "serie-d-access-playoff")) {
    addPromotedTeams(state, knockoutStageWinners(room, "serie-d-access-playoff"));
  }
}

function ensureRegionalGroupCupProgression(room) {
  ensureGroupKnockoutCupProgression(room, {
    stateKey: "copaNordeste",
    id: "copa-nordeste",
    name: "Copa do Nordeste",
    shortName: "Nordeste",
    familyId: "regionais",
    familyName: "Regionais",
    groupStage: "copa-nordeste-group",
    knockoutStages: ["copa-nordeste-qf", "copa-nordeste-sf", "copa-nordeste-final"],
    qualifiersPerGroup: 2
  });
  ensureGroupKnockoutCupProgression(room, {
    stateKey: "copaVerde",
    id: "copa-verde",
    name: "Copa Verde",
    shortName: "Copa Verde",
    familyId: "regionais",
    familyName: "Regionais",
    groupStage: "copa-verde-group",
    knockoutStages: ["copa-verde-r16", "copa-verde-qf", "copa-verde-sf", "copa-verde-final"],
    qualifiersPerGroup: 4
  });
}

function ensureGroupKnockoutCupProgression(room, config) {
  const state = room.competitionState?.[config.stateKey];
  if (!state?.groups?.length || !stageCompleted(room, config.groupStage)) {
    return;
  }
  state.generatedStages = state.generatedStages || {};
  if (!state.generatedStages[config.knockoutStages[0]]) {
    const qualifiers = state.groups
      .flatMap((group) => stageStandings(room, config.groupStage, "", group.teamIds)
        .slice(0, config.qualifiersPerGroup)
        .map((row) => row.teamId));
    const stage = config.knockoutStages[0];
    const cup = registerGenericCup(room, {
      id: config.id,
      name: config.name,
      shortName: config.shortName,
      familyId: config.familyId,
      familyName: config.familyName,
      stages: config.knockoutStages,
      notes: ["Fase de grupos concluida", "Mata-mata gerado automaticamente"],
      teamIds: uniqueTeamIds(state.groups.flatMap((group) => group.teamIds))
    });
    const fixture = genericCupStageFixture(room, cup, stage, qualifiers, 1);
    if (fixture) {
      insertFixtureBeforeCurrent(room, fixture);
      cup.generatedStages[stage] = { startRound: room.currentRound, teamIds: uniqueTeamIds(qualifiers) };
      state.generatedStages[stage] = { startRound: room.currentRound, teamIds: uniqueTeamIds(qualifiers) };
      pushLog(room, `${config.name} avancou para ${knockoutStageLabels[stage] || "mata-mata"}.`);
    }
  }
  const cup = room.competitionState?.genericCups?.[config.id];
  if (cup?.championTeamId) {
    state.championTeamId = cup.championTeamId;
  }
}

function ensureGenericCupProgression(room) {
  const cups = room.competitionState?.genericCups || {};
  for (const cup of Object.values(cups)) {
    if (!cup || cup.championTeamId) {
      continue;
    }
    cup.generatedStages = cup.generatedStages || {};
    cup.completedStages = cup.completedStages || {};
    for (const stage of cup.stages || []) {
      if (!cup.generatedStages[stage] || cup.completedStages[stage] || !stageCompleted(room, stage)) {
        continue;
      }
      const winners = knockoutStageWinners(room, stage);
      cup.completedStages[stage] = true;
      const stageIndex = cup.stages.indexOf(stage);
      const nextStage = cup.stages[stageIndex + 1] || "";
      const nextTeamIds = uniqueTeamIds([
        ...winners,
        ...(cup.stageEntrants?.[nextStage] || [])
      ]);
      if (nextStage && nextTeamIds.length >= 2 && !cup.generatedStages[nextStage]) {
        const fixture = genericCupStageFixture(room, cup, nextStage, nextTeamIds, stageIndex + 2);
        if (fixture) {
          insertFixtureBeforeCurrent(room, fixture);
          cup.generatedStages[nextStage] = {
            startRound: room.currentRound,
            teamIds: nextTeamIds
          };
          pushLog(room, `${cup.name} avancou para ${knockoutStageLabels[nextStage] || "proxima fase"}.`);
        }
      } else if (!nextStage && winners[0]) {
        cup.championTeamId = winners[0];
        pushLog(room, `${teamById.get(winners[0])?.shortName || "Um clube"} foi campeao da ${cup.name}.`);
      }
    }
  }
}

function insertFixtureBeforeCurrent(room, fixture) {
  const index = clamp(Number(room.currentRound || 1) - 1, 0, room.fixtures.length);
  room.fixtures.splice(index, 0, fixture);
  room.fixtures.forEach((item, itemIndex) => {
    item.round = itemIndex + 1;
  });
}

function initialSerieDStage(teamCount) {
  if (teamCount >= 64) return "serie-d-r64";
  if (teamCount >= 32) return "serie-d-r32";
  if (teamCount >= 16) return "serie-d-r16";
  if (teamCount >= 8) return "serie-d-qf";
  if (teamCount >= 4) return "serie-d-sf";
  if (teamCount >= 2) return "serie-d-final";
  return "";
}

function largestPowerOfTwoAtMost(value) {
  let power = 1;
  while (power * 2 <= value) {
    power *= 2;
  }
  return power;
}

function nextSerieDStage(stage) {
  return {
    "serie-d-r64": "serie-d-r32",
    "serie-d-r32": "serie-d-r16",
    "serie-d-r16": "serie-d-qf"
  }[stage] || "";
}

function appendSerieDKnockoutStage(room, stage, teamIds, startRound) {
  appendKnockoutStage(room, stage, teamIds, startRound, "D");
  room.competitionState.serieD.generatedStages[stage] = {
    startRound,
    teamIds: [...teamIds],
    tieIds: stageTieIds(stage, teamIds.length)
  };
}

function appendKnockoutStage(room, stage, teamIds, startRound, division) {
  const pairings = pairKnockoutTeams(teamIds);
  const firstLeg = [];
  const secondLeg = [];
  pairings.forEach(([seededTeamId, challengerTeamId], index) => {
    const tieId = `${stage}-${index + 1}`;
    const seededSlot = slotFromTeamId(room, seededTeamId);
    const challengerSlot = slotFromTeamId(room, challengerTeamId);
    if (!seededSlot || !challengerSlot) {
      return;
    }
    firstLeg.push(knockoutMatch(challengerSlot, seededSlot, division, stage, tieId, 1));
    secondLeg.push(knockoutMatch(seededSlot, challengerSlot, division, stage, tieId, 2));
  });
  appendMatchesToRound(room, startRound, firstLeg, {
    competitionId: `brasileirao-${String(division).toLowerCase()}`,
    competitionName: competitionNameForMatch(firstLeg[0] || { division, stage }),
    competitionRound: 1,
    stage
  });
  appendMatchesToRound(room, startRound + 1, secondLeg, {
    competitionId: `brasileirao-${String(division).toLowerCase()}`,
    competitionName: competitionNameForMatch(secondLeg[0] || { division, stage }),
    competitionRound: 2,
    stage
  });
}

function pairKnockoutTeams(teamIds) {
  const pairs = [];
  for (let index = 0; index < Math.floor(teamIds.length / 2); index += 1) {
    pairs.push([teamIds[index], teamIds[teamIds.length - 1 - index]]);
  }
  return pairs;
}

function knockoutMatch(homeSlot, awaySlot, division, stage, tieId, leg) {
  return {
    homeManagerId: homeSlot.managerId,
    awayManagerId: awaySlot.managerId,
    homeTeamId: homeSlot.teamId,
    awayTeamId: awaySlot.teamId,
    division,
    competitionId: `brasileirao-${String(division).toLowerCase()}`,
    stage,
    groupId: "",
    knockoutTieId: tieId,
    knockoutLeg: leg,
    homeGoals: null,
    awayGoals: null,
    report: ""
  };
}

function stageTieIds(stage, teamCount) {
  return Array.from({ length: Math.floor(teamCount / 2) }, (_, index) => `${stage}-${index + 1}`);
}

function slotFromTeamId(room, teamId) {
  const manager = currentTeamManager(room, teamId);
  if (manager?.teamId) {
    return { managerId: manager.id, teamId: manager.teamId };
  }
  if (teamById.get(teamId)?.stateOnly) {
    return { managerId: "", teamId };
  }
  const bot = ensureBotForTeam(room, teamId);
  return bot?.teamId ? { managerId: bot.id, teamId: bot.teamId } : null;
}

function appendRoundCollection(room, startRound, rounds) {
  rounds.forEach((round, index) => appendMatchesToRound(room, startRound + index, round.matches || [], {
    competitionId: round.matches?.[0]?.competitionId || "",
    competitionName: competitionNameForMatch(round.matches?.[0] || {}),
    familyId: competitionFamilyForMatch(round.matches?.[0] || {}).familyId,
    familyName: competitionFamilyForMatch(round.matches?.[0] || {}).familyName,
    competitionRound: round.round || index + 1,
    stage: round.matches?.[0]?.stage || "",
    groupId: round.matches?.[0]?.groupId || ""
  }));
}

function appendMatchesToRound(room, roundNumber, matches, metadata = {}) {
  if (!matches.length) {
    return;
  }
  while (room.fixtures.length < roundNumber) {
    room.fixtures.push({ round: room.fixtures.length + 1, matches: [] });
  }
  const fixture = room.fixtures[roundNumber - 1];
  const family = competitionFamilyForMatch({ ...matches[0], competitionId: metadata.competitionId || matches[0]?.competitionId });
  fixture.competitionId = fixture.competitionId || metadata.competitionId || matches[0]?.competitionId || "";
  fixture.competitionName = fixture.competitionName || metadata.competitionName || competitionNameForMatch(matches[0]);
  fixture.familyId = fixture.familyId || metadata.familyId || family.familyId;
  fixture.familyName = fixture.familyName || metadata.familyName || family.familyName;
  fixture.competitionRound = fixture.competitionRound || metadata.competitionRound || roundNumber;
  fixture.stage = fixture.stage || metadata.stage || matches[0]?.stage || "";
  fixture.groupId = fixture.groupId || metadata.groupId || matches[0]?.groupId || "";
  fixture.matches.push(...matches);
}

function trimEmptyFixtureTail(room) {
  while (room.fixtures.length && !room.fixtures[room.fixtures.length - 1]?.matches?.length) {
    room.fixtures.pop();
  }
}

function fixtureHasHumanTeam(room, fixture) {
  const humanTeamIds = new Set(humanManagers(room).map((manager) => manager.teamId).filter(Boolean));
  if (!fixture?.matches?.length || !humanTeamIds.size) {
    return false;
  }
  return fixture.matches.some((match) => humanTeamIds.has(match.homeTeamId) || humanTeamIds.has(match.awayTeamId));
}

function shouldShowNonHumanFixture(room, fixture) {
  return Boolean(fixture?.matches?.length) && room.settings?.showNoHumanLeagues === "yes";
}

function stageCompleted(room, stage) {
  const matches = stageMatches(room, stage);
  return matches.length > 0 && matches.every((match) => match.homeGoals !== null && match.homeGoals !== undefined);
}

function stageMatches(room, stage) {
  return (room.fixtures || []).flatMap((fixture) => fixture.matches || []).filter((match) => match.stage === stage);
}

function stageStandings(room, stage, division, teamIds = null) {
  const allowed = teamIds ? new Set(teamIds) : null;
  const rows = {};
  const ensureRow = (teamId) => {
    if (!teamId || (allowed && !allowed.has(teamId))) {
      return null;
    }
    rows[teamId] = rows[teamId] || {
      teamId,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      points: 0,
      form: [],
      team: teamById.get(teamId)
    };
    return rows[teamId];
  };

  const initialTeamIds = teamIds || teams
    .filter((team) => !division || (team.division || "A") === division)
    .map((team) => team.id);
  for (const teamId of initialTeamIds) {
    ensureRow(teamId);
  }

  for (const match of stageMatches(room, stage)) {
    if ((division && (match.division || "") !== division) || match.homeGoals === null || match.homeGoals === undefined) {
      continue;
    }
    const home = ensureRow(match.homeTeamId);
    const away = ensureRow(match.awayTeamId);
    if (!home || !away) {
      continue;
    }
    applyResultToStandaloneRows(home, away, Number(match.homeGoals || 0), Number(match.awayGoals || 0));
  }

  return Object.values(rows).map((row) => ({
    ...row,
    goalDifference: row.goalsFor - row.goalsAgainst
  })).sort(compareStandingsRows);
}

function applyResultToStandaloneRows(home, away, homeGoals, awayGoals) {
  home.played += 1;
  away.played += 1;
  home.goalsFor += homeGoals;
  home.goalsAgainst += awayGoals;
  away.goalsFor += awayGoals;
  away.goalsAgainst += homeGoals;
  if (homeGoals > awayGoals) {
    home.wins += 1;
    away.losses += 1;
    home.points += 3;
    home.form.push("V");
    away.form.push("D");
  } else if (homeGoals < awayGoals) {
    away.wins += 1;
    home.losses += 1;
    away.points += 3;
    away.form.push("V");
    home.form.push("D");
  } else {
    home.draws += 1;
    away.draws += 1;
    home.points += 1;
    away.points += 1;
    home.form.push("E");
    away.form.push("E");
  }
  home.form = home.form.slice(-5);
  away.form = away.form.slice(-5);
}

function compareStandingsRows(a, b) {
  return b.points - a.points
    || b.wins - a.wins
    || (b.goalsFor - b.goalsAgainst) - (a.goalsFor - a.goalsAgainst)
    || b.goalsFor - a.goalsFor
    || (a.team?.name || "").localeCompare(b.team?.name || "");
}

function knockoutStageWinners(room, stage) {
  return knockoutStageDecision(room, stage).map((tie) => tie.winnerTeamId).filter(Boolean);
}

function knockoutStageLosers(room, stage) {
  return knockoutStageDecision(room, stage).map((tie) => tie.loserTeamId).filter(Boolean);
}

function knockoutStageDecision(room, stage) {
  const ties = new Map();
  for (const match of stageMatches(room, stage)) {
    if (!match.knockoutTieId || match.homeGoals === null || match.homeGoals === undefined) {
      continue;
    }
    if (!ties.has(match.knockoutTieId)) {
      ties.set(match.knockoutTieId, { id: match.knockoutTieId, teams: new Map() });
    }
    const tie = ties.get(match.knockoutTieId);
    tie.teams.set(match.homeTeamId, Number(tie.teams.get(match.homeTeamId) || 0) + Number(match.homeGoals || 0));
    tie.teams.set(match.awayTeamId, Number(tie.teams.get(match.awayTeamId) || 0) + Number(match.awayGoals || 0));
  }
  return [...ties.values()].map((tie) => {
    const ordered = [...tie.teams.entries()].sort((a, b) => (
      b[1] - a[1]
      || teamPower(teamById.get(b[0])) - teamPower(teamById.get(a[0]))
      || a[0].localeCompare(b[0])
    ));
    const winnerTeamId = ordered[0]?.[0] || "";
    const loserTeamId = ordered[1]?.[0] || "";
    return { tieId: tie.id, winnerTeamId, loserTeamId };
  });
}

function addPromotedTeams(state, teamIds) {
  const promoted = new Set(state.promotedTeamIds || []);
  for (const teamId of teamIds) {
    if (teamId && promoted.size < SERIE_D_PROMOTED) {
      promoted.add(teamId);
    }
  }
  state.promotedTeamIds = [...promoted];
}

function createStandings(managers) {
  const standings = {};
  for (const manager of managers) {
    standings[manager.teamId] = {
      teamId: manager.teamId,
      managerId: manager.id,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      points: 0,
      form: []
    };
  }
  return standings;
}

function simulateRound(room) {
  const fixture = room.fixtures[room.currentRound - 1];
  if (!fixture) {
    return;
  }

  prepareTeamsForRound(room);
  syncFixtureManagers(room, fixture);
  const summaries = [];
  decrementAbsencesAfterRound(room);
  for (const match of fixture.matches) {
    const homeManager = room.managers.find((manager) => manager.id === match.homeManagerId);
    const awayManager = room.managers.find((manager) => manager.id === match.awayManagerId);
    const homeTeam = teamById.get(match.homeTeamId);
    const awayTeam = teamById.get(match.awayTeamId);
    prepareMatchRoster(homeManager, room);
    prepareMatchRoster(awayManager, room);
    const liveMatch = simulateMatchTimeline(
      homeTeam,
      awayTeam,
      homeManager,
      awayManager,
      summaries.length,
      match.division || homeTeam?.division || "A",
      0,
      2 + Math.floor(Math.random() * 5),
      1
    );

    match.homeGoals = liveMatch.homeGoals;
    match.awayGoals = liveMatch.awayGoals;
    match.report = liveMatch.report;
    match.events = liveMatch.events;
    if (shouldUpdateSeasonStandings(match)) {
      updateTable(room.standings, match);
    }
    applyMatchConsequences(room, match, liveMatch);
    applyMatchFinance(room, match);
    summaries.push(`${homeTeam.name} ${match.homeGoals} x ${match.awayGoals} ${awayTeam.name}`);
  }

  room.results.push({
    round: room.currentRound,
    competitionId: fixture.competitionId || fixture.matches[0]?.competitionId || "",
    competitionName: fixture.competitionName || competitionNameForMatch(fixture.matches[0] || {}),
    familyId: fixture.familyId || competitionFamilyForMatch({ ...fixture.matches[0], competitionId: fixture.competitionId || fixture.matches[0]?.competitionId }).familyId,
    familyName: fixture.familyName || competitionFamilyForMatch({ ...fixture.matches[0], competitionId: fixture.competitionId || fixture.matches[0]?.competitionId }).familyName,
    competitionRound: fixture.competitionRound || room.currentRound,
    stage: fixture.stage || fixture.matches[0]?.stage || "",
    groupId: fixture.groupId || fixture.matches[0]?.groupId || "",
    playedAt: new Date().toISOString(),
    matches: fixture.matches.map((match) => ({ ...match }))
  });
  evaluateCareers(room);
  pushLog(room, `Rodada ${room.currentRound}: ${summaries.join("; ")}.`);
}

function teamMatchRatings(team, manager, plan, homeBonus = 0) {
  const shape = planModifiers(plan);
  const power = lineupPower(lineupPlayers(manager), plan.formation);
  const morale = Number(team?.morale || 70);
  const midfieldBase = Number(team?.midfield || 10) + morale * 0.05 + power.midfield * 0.27 - power.structureRisk * 4;
  const midfield = clampNumber(midfieldBase * power.midfieldMultiplier, 2, 150);
  const attackBase = Number(team?.attack || 10) + midfield * 0.15 + morale * 0.05 + shape.attack + power.attack * 0.24 + homeBonus - power.structureRisk * 3;
  const defenseBase = Number(team?.defense || 10) + midfield * 0.12 + shape.defense + power.defense * 0.28 + homeBonus * 0.35 - power.structureRisk * 4.5;

  return {
    attack: clampNumber(attackBase * power.attackMultiplier, 1, 160),
    midfield,
    defense: clampNumber(defenseBase * power.defenseMultiplier, 1, 160),
    shape,
    power
  };
}

function matchGoalExpectation(ownRating, opponentRating, base) {
  const attackSide = ownRating.attack + ownRating.midfield * 0.12;
  const defenseSide = opponentRating.defense + opponentRating.midfield * 0.09;
  const tacticalEdge = opponentRating.power.structureRisk * 0.18 - ownRating.power.structureRisk * 0.12;
  const tiredPenalty = ownRating.power.exhaustedCount * 0.08 + ownRating.power.tiredCount * 0.035;
  return clampNumber(base + (attackSide - defenseSide) / 38 + ownRating.shape.tempo * 0.05 + tacticalEdge - tiredPenalty, 0.04, 4.5);
}

function tacticalReport(homePower, awayPower) {
  const notes = [];
  if (homePower.structureRisk >= 2.4) {
    notes.push("Mandante sofreu com desorganizacao tatica.");
  }
  if (awayPower.structureRisk >= 2.4) {
    notes.push("Visitante deixou espacos por desequilibrio na formacao.");
  }
  if (homePower.exhaustedCount + awayPower.exhaustedCount >= 3) {
    notes.push("O cansaco pesou no ritmo e aumentou o risco fisico.");
  }
  return notes.length ? ` ${notes.join(" ")}` : "";
}

function simulateMatchTimeline(home, away, homeManager, awayManager, matchIndex, division, firstHalfAdded, secondHalfAdded, durationSeconds) {
  const homePlan = matchPlan(homeManager);
  const awayPlan = matchPlan(awayManager);
  const homeLineup = lineupPlayers(homeManager);
  const awayLineup = lineupPlayers(awayManager);
  const homeRating = teamMatchRatings(home, homeManager, homePlan, 3);
  const awayRating = teamMatchRatings(away, awayManager, awayPlan, 0);
  const homeLambda = matchGoalExpectation(homeRating, awayRating, 1.14);
  const awayLambda = matchGoalExpectation(awayRating, homeRating, 1.02);
  const homeGoals = poisson(homeLambda);
  const awayGoals = poisson(awayLambda);
  const events = [];

  addFixedEvent(events, matchIndex, 1, "start", `${home.shortName} x ${away.shortName}: comeca a partida.`);
  addFixedEvent(events, matchIndex, 45, "halftime", `Intervalo em ${home.stadium}. Tecnicos conversam com o elenco.`);
  addFixedEvent(events, matchIndex, 46, "start", `Comeca o segundo tempo em ${home.stadium}.`);

  addGoalEvents(events, matchIndex, home, homeLineup, homeManager, "home", homeGoals, firstHalfAdded, secondHalfAdded);
  addGoalEvents(events, matchIndex, away, awayLineup, awayManager, "away", awayGoals, firstHalfAdded, secondHalfAdded);
  addMatchIncidents(
    events,
    matchIndex,
    home,
    away,
    homeLineup,
    awayLineup,
    homeManager,
    awayManager,
    firstHalfAdded,
    secondHalfAdded,
    homeRating.power,
    awayRating.power
  );

  events.sort((a, b) => a.minute - b.minute || eventPriority(a.type) - eventPriority(b.type));
  addFixedEvent(events, matchIndex, 90 + secondHalfAdded, "fulltime", `Fim de jogo: ${home.shortName} ${homeGoals} x ${awayGoals} ${away.shortName}.`);
  events.sort((a, b) => a.minute - b.minute || eventPriority(a.type) - eventPriority(b.type));

  const tone = homeGoals === awayGoals
    ? "partida equilibrada"
    : homeGoals > awayGoals
      ? `${home.name} controlou os momentos decisivos`
      : `${away.name} venceu fora com eficiencia`;

  return {
    matchIndex,
    division,
    homeTeamId: home.id,
    awayTeamId: away.id,
    homeTeamName: home.shortName,
    awayTeamName: away.shortName,
    homeTeamColors: home.colors,
    awayTeamColors: away.colors,
    stadium: home.stadium,
    capacity: home.capacity,
    homeGoals,
    awayGoals,
    report: `${tone}. Ritmo ${describeIntensity(homePlan.intensity, awayPlan.intensity)}.${tacticalReport(homeRating.power, awayRating.power)}`,
    events: events.map((event) => ({
      ...event,
      secondOffset: minuteToSecond(event.minute, firstHalfAdded, secondHalfAdded, durationSeconds)
    }))
  };
}

function addGoalEvents(events, matchIndex, team, lineup, manager, side, goals, firstHalfAdded, secondHalfAdded) {
  const usedMinutes = new Set(events.map((event) => event.minute));
  for (let index = 0; index < goals; index += 1) {
    let minute = randomMatchMinute(firstHalfAdded, secondHalfAdded);
    while (usedMinutes.has(minute)) {
      minute = randomMatchMinute(firstHalfAdded, secondHalfAdded);
    }
    usedMinutes.add(minute);
    const penalty = Math.random() < 0.12;
    const scorer = penalty ? pickPenaltyTaker(lineup, manager?.penaltyTakerId) : pickScorer(lineup);
    const assist = pickAssist(lineup, scorer?.id);
    events.push({
      matchIndex,
      minute,
      type: penalty ? "penalty-goal" : "goal",
      side,
      teamId: team.id,
      teamName: team.shortName,
      playerId: scorer?.id || "",
      player: scorer?.name || "Atacante",
      text: penalty
        ? `${team.shortName}: gol de penalti de ${scorer?.name || "atacante"}!`
        : `${team.shortName}: gol de ${scorer?.name || "atacante"}${assist ? `, passe de ${assist.name}` : ""}.`
    });
  }
}

function addMatchIncidents(events, matchIndex, home, away, homeLineup, awayLineup, homeManager, awayManager, firstHalfAdded, secondHalfAdded, homePower, awayPower) {
  const incidentCount = clampNumber(5 + Math.floor(Math.random() * 5) + Math.round(((homePower?.structureRisk || 0) + (awayPower?.structureRisk || 0)) / 4), 5, 12);
  for (let index = 0; index < incidentCount; index += 1) {
    const type = pickIncidentType(homePower, awayPower);
    const homeSide = pickIncidentHomeSide(type, homePower, awayPower);
    const team = homeSide ? home : away;
    const lineup = homeSide ? homeLineup : awayLineup;
    const manager = homeSide ? homeManager : awayManager;
    const opponent = homeSide ? away : home;
    const player = type === "penalty-miss"
      ? pickPenaltyTaker(lineup, manager?.penaltyTakerId)
      : type === "injury"
        ? pickTiredPlayer(lineup)
        : pickAny(lineup);
    const minute = randomMatchMinute(firstHalfAdded, secondHalfAdded);
    events.push({
      matchIndex,
      minute,
      type,
      side: homeSide ? "home" : "away",
      teamId: team.id,
      teamName: team.shortName,
      playerId: player?.id || "",
      player: player?.name || "Jogador",
      severity: type === "injury" ? injurySeverity(player, homeSide ? homePower : awayPower) : "",
      text: incidentText(type, team, opponent, player)
    });

    if ((type === "yellow" || type === "red") && Math.random() < foulInjuryChance(type, player, homeSide ? awayPower : homePower)) {
      const victimLineup = homeSide ? awayLineup : homeLineup;
      const victimTeam = homeSide ? away : home;
      const victim = pickTiredPlayer(victimLineup);
      if (victim) {
        events.push({
          matchIndex,
          minute: Math.min(90 + secondHalfAdded, minute + (Math.random() < 0.5 ? 0 : 1)),
          type: "injury",
          side: homeSide ? "away" : "home",
          teamId: victimTeam.id,
          teamName: victimTeam.shortName,
          playerId: victim.id,
          player: victim.name,
          severity: type === "red" ? "serious" : "minor",
          text: `${victim.name}, do ${victimTeam.shortName}, sente a pancada apos falta dura e recebe atendimento.`
        });
      }
    }
  }

  events.push({
    matchIndex,
    minute: 45,
    type: "stoppage",
    side: "",
    teamId: "",
    teamName: "",
    player: "",
    text: `Arbitragem indica ${firstHalfAdded} minuto(s) de acrescimo no primeiro tempo.`
  });
  events.push({
    matchIndex,
    minute: 90,
    type: "stoppage",
    side: "",
    teamId: "",
    teamName: "",
    player: "",
    text: `Arbitragem indica ${secondHalfAdded} minuto(s) de acrescimo no segundo tempo.`
  });
}

function pickIncidentType(homePower = {}, awayPower = {}) {
  const cardRisk = ((homePower.cardRisk || 0) + (awayPower.cardRisk || 0)) / 2;
  const injuryRisk = ((homePower.injuryRisk || 0) + (awayPower.injuryRisk || 0)) / 2;
  const structureRisk = ((homePower.structureRisk || 0) + (awayPower.structureRisk || 0)) / 2;
  return weightedChoice([
    ["chance", 22],
    ["save", 13],
    ["corner", 11],
    ["offside", 5],
    ["foul", 12 + cardRisk * 0.55],
    ["yellow", 9 + cardRisk * 0.4],
    ["red", 0.22 + cardRisk * 0.035],
    ["injury", 0.75 + injuryRisk * 0.25],
    ["penalty-miss", 1 + structureRisk * 0.12]
  ]);
}

function pickIncidentHomeSide(type, homePower = {}, awayPower = {}) {
  let homeWeight = 1;
  let awayWeight = 1;
  if (type === "injury") {
    homeWeight = 1 + (homePower.injuryRisk || 0);
    awayWeight = 1 + (awayPower.injuryRisk || 0);
  } else if (type === "foul" || type === "yellow" || type === "red") {
    homeWeight = 1 + (homePower.cardRisk || 0);
    awayWeight = 1 + (awayPower.cardRisk || 0);
  } else {
    homeWeight = 10 + (homePower.attack || 0) + (homePower.midfield || 0) * 0.18;
    awayWeight = 10 + (awayPower.attack || 0) + (awayPower.midfield || 0) * 0.18;
  }
  return Math.random() * (homeWeight + awayWeight) < homeWeight;
}

function foulInjuryChance(cardType, offender, victimPower = {}) {
  const base = cardType === "red" ? 0.24 : 0.035;
  const offenderAggression = Number(offender?.quality || 50) < 45 ? 0.01 : 0;
  return clampNumber(base + offenderAggression + Number(victimPower.injuryRisk || 0) * 0.008, 0.01, cardType === "red" ? 0.5 : 0.12);
}

function incidentText(type, team, opponent, player) {
  const name = player?.name || "jogador";
  const texts = {
    chance: `${team.shortName} chega com perigo com ${name}.`,
    save: `Grande defesa contra finalizacao do ${team.shortName}.`,
    corner: `${team.shortName} ganha escanteio pela direita.`,
    offside: `${team.shortName} tem ataque parado por impedimento.`,
    foul: `Falta dura em jogador do ${team.shortName}.`,
    yellow: `Cartao amarelo para ${name}, do ${team.shortName}.`,
    red: `Cartao vermelho para ${name}, do ${team.shortName}.`,
    substitution: `${team.shortName} prepara substituicao para controlar o ritmo.`,
    var: `VAR revisa lance envolvendo ${team.shortName}; decisao de campo mantida.`,
    injury: `${name}, do ${team.shortName}, sente dores e recebe atendimento.`,
    "penalty-miss": `${team.shortName} desperdicou penalti! ${opponent.shortName} respira.`
  };
  return texts[type] || `${team.shortName} troca passes no campo de ataque.`;
}

function randomMatchMinute(firstHalfAdded, secondHalfAdded) {
  const total = 90 + firstHalfAdded + secondHalfAdded;
  const minute = 2 + Math.floor(Math.random() * (total - 3));
  if (minute === 46) {
    return 47;
  }
  return minute;
}

function minuteToSecond(minute, firstHalfAdded, secondHalfAdded, durationSeconds) {
  const total = 90 + firstHalfAdded + secondHalfAdded;
  return Math.max(0, Math.min(durationSeconds - 1, Math.round((minute / total) * durationSeconds)));
}

function eventPriority(type) {
  return {
    start: 0,
    goal: 1,
    "penalty-goal": 1,
    halftime: 2,
    fulltime: 3
  }[type] ?? 4;
}

function addFixedEvent(events, matchIndex, minute, type, text) {
  events.push({ matchIndex, minute, type, side: "", teamId: "", teamName: "", player: "", text });
}


function playMatch(home, away, homePlan, awayPlan, homeManager, awayManager) {
  const homeRating = teamMatchRatings(home, homeManager, homePlan, 3);
  const awayRating = teamMatchRatings(away, awayManager, awayPlan, 0);
  const homeLambda = matchGoalExpectation(homeRating, awayRating, 1.14);
  const awayLambda = matchGoalExpectation(awayRating, homeRating, 1.02);
  const homeGoals = poisson(homeLambda);
  const awayGoals = poisson(awayLambda);

  const tone = homeGoals === awayGoals
    ? "partida equilibrada"
    : homeGoals > awayGoals
      ? `${home.name} controlou os momentos decisivos`
      : `${away.name} venceu fora com eficiencia`;

  return {
    homeGoals,
    awayGoals,
    report: `${tone}. Ritmo ${describeIntensity(homePlan.intensity, awayPlan.intensity)}.${tacticalReport(homeRating.power, awayRating.power)}`
  };
}

function planModifiers(plan) {
  const formation = {
    balanced: { attack: 0, defense: 0 },
    offensive: { attack: 6, defense: -4 },
    defensive: { attack: -4, defense: 6 },
    compact: { attack: -1, defense: 3 },
    "433": { attack: 5, defense: -2 },
    "433d": { attack: 2, defense: 2 },
    "433o": { attack: 7, defense: -4 },
    "442": { attack: 1, defense: 1 },
    "442d": { attack: 2, defense: 2 },
    "352": { attack: 3, defense: 0 },
    "343": { attack: 6, defense: -3 },
    "4231": { attack: 2, defense: 2 },
    "4141": { attack: -1, defense: 4 },
    "451": { attack: -2, defense: 5 },
    "532": { attack: -2, defense: 6 },
    "541": { attack: -4, defense: 7 },
    "424": { attack: 8, defense: -5 },
    "3421": { attack: 4, defense: 0 },
    "3412": { attack: 4, defense: 1 },
    "4312": { attack: 3, defense: 2 },
    "4222": { attack: 4, defense: 0 },
    "4132": { attack: 2, defense: 3 },
    "523": { attack: 1, defense: 5 },
    "5212": { attack: 0, defense: 6 },
    "361": { attack: 1, defense: 3 },
    "attack10": { attack: 12, defense: -10 }
  }[plan.formation] || { attack: 0, defense: 0 };

  const style = {
    possession: { attack: 1, defense: 2 },
    direct: { attack: 4, defense: -1 },
    counter: { attack: 2, defense: 3 },
    pressure: { attack: 3, defense: -2 }
  }[plan.style] || { attack: 0, defense: 0 };

  const focus = {
    attack: { attack: 4, defense: -3 },
    balance: { attack: 0, defense: 0 },
    defense: { attack: -3, defense: 4 }
  }[plan.focus] || { attack: 0, defense: 0 };

  const tempo = clampNumber(plan.intensity, 1, 5) - 3;
  return {
    attack: formation.attack + style.attack + focus.attack + tempo * 1.7,
    defense: formation.defense + style.defense + focus.defense - Math.max(0, tempo) * 0.8,
    tempo
  };
}

function updateTable(standings, match) {
  const home = standings[match.homeTeamId];
  const away = standings[match.awayTeamId];
  home.played += 1;
  away.played += 1;
  home.goalsFor += match.homeGoals;
  home.goalsAgainst += match.awayGoals;
  away.goalsFor += match.awayGoals;
  away.goalsAgainst += match.homeGoals;

  if (match.homeGoals > match.awayGoals) {
    home.wins += 1;
    away.losses += 1;
    home.points += 3;
    home.form.push("V");
    away.form.push("D");
  } else if (match.homeGoals < match.awayGoals) {
    away.wins += 1;
    home.losses += 1;
    away.points += 3;
    away.form.push("V");
    home.form.push("D");
  } else {
    home.draws += 1;
    away.draws += 1;
    home.points += 1;
    away.points += 1;
    home.form.push("E");
    away.form.push("E");
  }

  home.form = home.form.slice(-5);
  away.form = away.form.slice(-5);
}

function decrementAbsencesAfterRound(room) {
  const teamIds = new Set((room.fixtures[room.currentRound - 1]?.matches || [])
    .flatMap((match) => [match.homeTeamId, match.awayTeamId]));
  for (const teamId of teamIds) {
    const team = teamById.get(teamId);
    for (const player of team?.squad || []) {
      if (player.suspendedRounds > 0) {
        player.suspendedRounds -= 1;
      }
      if (player.injuredRounds > 0) {
        player.injuredRounds -= 1;
      }
    }
  }
}

function applyMatchConsequences(room, match, liveMatch) {
  const homeManager = currentTeamManager(room, match.homeTeamId);
  const awayManager = currentTeamManager(room, match.awayTeamId);
  applyFitnessForMatch(homeManager, liveMatch);
  applyFitnessForMatch(awayManager, liveMatch);

  for (const event of liveMatch.events || []) {
    const team = teamById.get(event.teamId);
    const player = team?.squad?.find((item) => item.id === event.playerId || item.name === event.player);
    if (!player) {
      continue;
    }
    if (event.type === "yellow") {
      player.yellowCards = Number(player.yellowCards || 0) + 1;
      if (player.yellowCards >= 3) {
        player.yellowCards = 0;
        player.suspendedRounds = Math.max(Number(player.suspendedRounds || 0), 1);
      }
    }
    if (event.type === "red") {
      player.suspendedRounds = Math.max(Number(player.suspendedRounds || 0), 2);
    }
    if (event.type === "injury") {
      const fitness = Number(player.fitness || 80);
      const age = Number(player.age || 24);
      const fatiguePenalty = fitness < 45 ? 3 : fitness < 60 ? 2 : fitness < 75 ? 1 : 0;
      const agePenalty = age >= 35 ? 2 : age >= 32 ? 1 : 0;
      const severityPenalty = event.severity === "serious" ? 4 + Math.floor(Math.random() * 3) : event.severity === "muscle" ? 2 : 0;
      const rounds = 1 + Math.floor(Math.random() * 3) + fatiguePenalty + agePenalty + severityPenalty;
      player.injuredRounds = Math.max(Number(player.injuredRounds || 0), rounds);
      player.fitness = Math.max(18, fitness - 14 - fatiguePenalty * 5 - severityPenalty * 2);
    }
  }
}

function applyFitnessForMatch(manager, liveMatch = null) {
  const team = teamById.get(manager?.teamId);
  if (!team) {
    return;
  }
  const minutesById = matchMinutesForManager(manager, liveMatch);
  const intensity = clampNumber(Number(matchPlan(manager).intensity || 3), 1, 5);
  for (const player of team.squad) {
    const minutes = Number(minutesById[player.id] || 0);
    if (minutes > 0) {
      const age = Number(player.age || 24);
      if (naturalRole(player.position) === "G") {
        player.gamesInRow = Number(player.gamesInRow || 0) + 1;
        player.fitness = 100;
        continue;
      }
      const before = Number(player.fitness || 90);
      const ageFatigue = age <= 18 ? 2 : age <= 22 ? 4 : age <= 28 ? 6 : age <= 32 ? 8 : age <= 35 ? 11 : 14;
      const repeatFactor = age <= 22 ? 0.8 : age <= 30 ? 1.2 : 1.8;
      const repeatFatigue = Math.max(0, Number(player.gamesInRow || 0)) * repeatFactor;
      const lowFitnessTax = before < 45 ? 7 : before < 60 ? 5 : before < 75 ? 2 : 0;
      const intensityTax = Math.max(0, intensity - 3) * 2;
      const minutesFactor = clampNumber(minutes / 90, 0.2, 1);
      const loss = Math.round((ageFatigue + repeatFatigue + lowFitnessTax + intensityTax) * minutesFactor);
      player.gamesInRow = Number(player.gamesInRow || 0) + 1;
      player.fitness = clamp(before - loss, 15, 100);
    } else {
      player.gamesInRow = Math.max(0, Number(player.gamesInRow || 0) - 1);
      const before = Number(player.fitness || 80);
      player.fitness = before < 30 ? Math.max(before, 80) : 100;
    }
  }
}

function matchMinutesForManager(manager, liveMatch = null) {
  const minutes = {};
  if (!manager?.teamId) {
    return minutes;
  }
  const side = liveMatch?.homeTeamId === manager.teamId ? "home" : liveMatch?.awayTeamId === manager.teamId ? "away" : "";
  const starters = Array.isArray(manager.matchStartingLineup) && manager.matchStartingLineup.length
    ? manager.matchStartingLineup
    : normalizeLineup(manager, manager.lineup);
  starters.forEach((playerId) => {
    minutes[playerId] = 90;
  });
  if (!side || !Array.isArray(liveMatch?.events)) {
    return minutes;
  }
  const substitutions = liveMatch.events
    .filter((event) => event.type === "substitution" && event.side === side && event.teamId === manager.teamId)
    .sort((a, b) => Number(a.minute || 46) - Number(b.minute || 46));
  for (const event of substitutions) {
    const minute = clamp(Math.round(Number(event.minute || 46)), 1, 90);
    const outId = event.outPlayerId || "";
    const inId = event.inPlayerId || event.playerId || "";
    if (outId && minutes[outId] !== undefined) {
      minutes[outId] = Math.min(minutes[outId], minute);
    }
    if (inId) {
      minutes[inId] = Math.max(Number(minutes[inId] || 0), 90 - minute);
    }
  }
  return minutes;
}

function sortedStandings(room) {
  return Object.values(room.standings)
    .map((row) => ({
      ...row,
      goalDifference: row.goalsFor - row.goalsAgainst,
      team: publicTeamBrief(teamById.get(row.teamId)),
      manager: publicManagerBrief(currentTeamManager(room, row.teamId) || room.managers.find((manager) => manager.id === row.managerId))
    }))
    .sort((a, b) => (
      b.points - a.points ||
      b.goalDifference - a.goalDifference ||
      b.goalsFor - a.goalsFor ||
      a.team.name.localeCompare(b.team.name)
    ));
}

function sortedStandingsByDivision(room) {
  const grouped = {};
  for (const row of sortedStandings(room)) {
    const sourceTeam = teamById.get(row.teamId);
    if (sourceTeam?.stateOnly) {
      continue;
    }
    const division = sourceTeam?.division || row.team?.division || "A";
    grouped[division] = grouped[division] || [];
    grouped[division].push(row);
  }
  return grouped;
}

function divisionOrderValue(division = "A") {
  const order = { A: 1, B: 2, C: 3, D: 4 };
  return order[String(division).toUpperCase()] || 99;
}

function leagueRegulationForDivision(division = "A") {
  const normalized = String(division).toUpperCase();
  const base = {
    tableType: "points",
    classificationMode: "league",
    tieBreakers: ["points", "wins", "goalDifference", "goalsFor"],
    promotionSpots: 0,
    relegationSpots: 0,
    notes: []
  };

  if (normalized === "A") {
    return {
      ...base,
      relegationSpots: 4,
      continentalZones: true,
      notes: ["Pontos corridos em turno e returno", "4 ultimos caem para a Serie B"]
    };
  }

  if (normalized === "B") {
    return {
      ...base,
      promotionSpots: 4,
      relegationSpots: 4,
      notes: ["Pontos corridos em turno e returno", "4 primeiros sobem para a Serie A", "4 ultimos caem para a Serie C"]
    };
  }

  if (normalized === "C") {
    return {
      ...base,
      classificationMode: "mixed",
      promotionSpots: 4,
      relegationSpots: SERIE_C_RELEGATED,
      notes: ["1a fase todos contra todos em turno unico", "8 melhores vao aos quadrangulares", `${SERIE_C_RELEGATED} ultimos caem para a Serie D`]
    };
  }

  if (normalized === "D") {
    return {
      ...base,
      classificationMode: "group-knockout",
      promotionSpots: SERIE_D_PROMOTED,
      notes: [`Grupos de ${SERIE_D_GROUP_SIZE} em ida e volta`, "4 melhores de cada grupo vao ao mata-mata", `${SERIE_D_PROMOTED} clubes sobem para a Serie C`]
    };
  }

  return {
    ...base,
    promotionSpots: 4,
    relegationSpots: 4,
    notes: [`4 primeiros sobem para a Serie ${normalized === "B" ? "A" : "B"}`, `4 ultimos caem para a Serie ${normalized === "B" ? "C" : "D"}`]
  };
}

function publicCompetitions(room, options = {}) {
  const includeMatches = Boolean(options.includeMatches);
  const includeExtras = options.includeExtras !== false;
  const divisions = [...new Set(teams.filter((team) => !team.stateOnly).map((team) => team.division || "A"))]
    .sort((a, b) => divisionOrderValue(a) - divisionOrderValue(b));

  const brasileirao = divisions.map((division) => ({
    id: `brasileirao-${String(division).toLowerCase()}`,
    name: `Brasileirao Serie ${division}`,
    shortName: `Serie ${division}`,
    country: "Brasil",
    familyId: "brasileirao",
    familyName: "Brasileirao",
    type: division === "D" ? "group-knockout" : division === "C" ? "mixed" : "league",
    standingsKey: division,
    regulation: leagueRegulationForDivision(division)
  }));
  const extras = includeExtras
    ? mergeCompetitionDescriptors([
      ...defaultBrazilExtraCompetitions(room),
      ...(Array.isArray(room.competitionState?.extraCompetitions) ? room.competitionState.extraCompetitions : [])
    ]).map((competition) => includeMatches && (competition.type === "cup" || Array.isArray(competition.stages))
      ? { ...competition, matches: competitionCupMatches(room, competition.id) }
      : competition)
    : [];
  return [...brasileirao, ...extras]
    .sort((a, b) => competitionFamilySortValue(a.familyId) - competitionFamilySortValue(b.familyId)
      || divisionOrderValue(a.standingsKey || "Z") - divisionOrderValue(b.standingsKey || "Z")
      || String(a.name || "").localeCompare(String(b.name || "")));
}

function competitionCupMatches(room, competitionId) {
  return (room.fixtures || [])
    .flatMap((fixture) => (fixture.matches || []).map((match) => ({ fixture, match })))
    .filter(({ fixture, match }) => (match.competitionId || fixture.competitionId) === competitionId)
    .map(({ fixture, match }) => {
      const stage = match.stage || fixture.stage || "";
      const played = match.homeGoals !== null && match.homeGoals !== undefined;
      return {
        id: match.knockoutTieId || `${competitionId}-${fixture.round}-${match.homeTeamId}-${match.awayTeamId}`,
        round: fixture.round,
        competitionRound: fixture.competitionRound || fixture.round,
        stage,
        stageLabel: knockoutStageLabels[stage] || stage.replace(`${competitionId}-`, "").replaceAll("-", " "),
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        homeTeam: publicTeamBrief(teamById.get(match.homeTeamId)),
        awayTeam: publicTeamBrief(teamById.get(match.awayTeamId)),
        homeGoals: played ? Number(match.homeGoals || 0) : null,
        awayGoals: played ? Number(match.awayGoals || 0) : null,
        played
      };
    });
}

function mergeCompetitionDescriptors(list = []) {
  const map = new Map();
  for (const item of list) {
    if (item?.id) {
      map.set(item.id, { ...(map.get(item.id) || {}), ...item });
    }
  }
  return [...map.values()];
}

function defaultBrazilExtraCompetitions(room = null) {
  const descriptors = [];
  for (const [uf, format] of Object.entries(stateChampionshipFormats)) {
    const serieAIds = stateSeriesTeamIds(room, uf, format, "A");
    const serieBIds = stateSeriesTeamIds(room, uf, format, "B");
    if (serieAIds.length < 2 && serieBIds.length < 2) {
      continue;
    }
    const series = [
      { level: "A", ids: serieAIds, label: format.topDivision || "Serie A", relegationSpots: format.relegated || 1 },
      { level: "B", ids: serieBIds, label: format.secondDivision || "Serie B", promotionSpots: Math.min(2, Math.max(1, Number(format.relegated || 2))) }
    ].filter((item) => item.ids.length >= 2);

    for (const serie of series) {
      const competitionId = `estadual-${uf.toLowerCase()}-${serie.level.toLowerCase()}`;
      descriptors.push({
        id: competitionId,
        name: `${format.name} ${serie.label}`,
        shortName: `${format.name} ${serie.level}`,
        country: "Brasil",
        familyId: "estaduais",
        familyName: "Estaduais",
        type: "group-knockout",
        stage: `${competitionId}-fase`,
        teamIds: serie.ids,
        regulation: {
          classificationMode: "group-knockout",
          promotionSpots: Number(serie.promotionSpots || 0),
          relegationSpots: Number(serie.relegationSpots || 0),
          notes: [`${Number(format.qualifiers || 4)} melhores avancam`, serie.level === "A" && format.secondDivision ? `${format.relegated || 1} caem` : serie.level === "B" ? `${serie.promotionSpots || 1} sobem` : "Formato estadual"]
        }
      });
    }
  }

  const nordesteIds = copaNordesteParticipantIds(room);
  if (nordesteIds.length >= 4) {
    const groups = groupSlots(nordesteIds, Math.ceil(nordesteIds.length / COPA_NORDESTE_GROUP_COUNT)).map((teamIds, index) => ({
      id: `NE${index + 1}`,
      name: `Grupo ${index + 1}`,
      teamIds
    }));
    descriptors.push({
      id: "copa-nordeste",
      name: "Copa do Nordeste",
      shortName: "Nordeste",
      country: "Brasil",
      familyId: "regionais",
      familyName: "Regionais",
      type: "group-knockout",
      stage: "copa-nordeste-group",
      groups,
      regulation: {
        classificationMode: "group-knockout",
        notes: ["20 clubes por vagas estaduais/ranking", "4 grupos", "2 melhores de cada grupo avancam ao mata-mata"]
      }
    });
  }

  const copaVerdeIds = copaVerdeParticipantIds(room);
  const copaBrasilQualification = copaBrasilQualificationForRoom(room);
  const copaBrasilIds = copaBrasilQualification.participants;
  const supercopaIds = supercopaParticipantIds(room);

  descriptors.push(
    {
      id: "copa-verde",
      name: "Copa Verde",
      shortName: "Copa Verde",
      country: "Brasil",
      familyId: "regionais",
      familyName: "Regionais",
      type: "group-knockout",
      teamIds: copaVerdeIds,
      stage: "copa-verde-group",
      groups: groupSlots(copaVerdeIds, Math.ceil(copaVerdeIds.length / COPA_VERDE_GROUP_COUNT)).map((teamIds, index) => ({ id: `CV${index + 1}`, name: `Grupo ${index + 1}`, teamIds })),
      stages: ["copa-verde-r16", "copa-verde-qf", "copa-verde-sf", "copa-verde-final"],
      regulation: { classificationMode: "group-knockout", notes: ["24 clubes por vagas estaduais/ranking regional", "4 grupos", "4 melhores de cada grupo avancam ao mata-mata"] }
    },
    {
      id: "copa-brasil",
      name: "Copa do Brasil",
      shortName: "Copa do Brasil",
      country: "Brasil",
      familyId: "copa-brasil",
      familyName: "Copa do Brasil",
      type: "cup",
      teamIds: copaBrasilIds,
      stages: ["copa-brasil-r1", "copa-brasil-r2", "copa-brasil-r3", "copa-brasil-r4", "copa-brasil-r5", "copa-brasil-r16", "copa-brasil-qf", "copa-brasil-sf", "copa-brasil-final"],
      regulation: { classificationMode: "knockout", notes: ["126 clubes", "Série A entra na 5a fase", "Vagas via estaduais, regionais, Série C e Série D"] }
    },
    {
      id: "supercopa-brasil",
      name: "Supercopa do Brasil",
      shortName: "Supercopa",
      country: "Brasil",
      familyId: "supercopa-brasil",
      familyName: "Supercopa do Brasil",
      type: "cup",
      teamIds: supercopaIds,
      stages: ["supercopa-brasil-final"],
      regulation: { classificationMode: "knockout", notes: ["Final unica"] }
    }
  );

  return descriptors;
}

function normalizePlan(plan = {}) {
  const formations = ["balanced", "offensive", "defensive", "compact", "433", "433d", "433o", "442", "442d", "352", "343", "4231", "4141", "451", "532", "541", "424", "3421", "3412", "4312", "4222", "4132", "523", "5212", "361", "attack10"];
  const normalized = {
    formation: formations.includes(plan.formation) ? plan.formation : "433",
    style: ["possession", "direct", "counter", "pressure"].includes(plan.style) ? plan.style : "possession",
    focus: ["attack", "balance", "defense"].includes(plan.focus) ? plan.focus : "balance",
    intensity: clamp(Number(plan.intensity || 3), 1, 5)
  };
  return normalized;
}

function normalizeLineup(manager, requestedLineup = []) {
  const team = teamById.get(manager?.teamId);
  if (!team) {
    return [];
  }
  ensureTeamSquadDepth(team);
  const validIds = new Set(team.squad.map((player) => player.id));
  const unique = Array.from(new Set(Array.isArray(requestedLineup) ? requestedLineup : []))
    .filter((id) => validIds.has(id) && isPlayerAvailable(team.squad.find((player) => player.id === id)));
  const completed = [...unique];
  for (const id of preferredLineup(team)) {
    if (completed.length >= 11) {
      break;
    }
    if (!completed.includes(id)) {
      completed.push(id);
    }
  }
  return completed.slice(0, 11);
}

function matchBench(manager, size = MATCH_BENCH_SIZE) {
  const team = teamById.get(manager?.teamId);
  if (!team) {
    return [];
  }
  ensureTeamSquadDepth(team);
  const lineup = new Set(normalizeLineup(manager, manager.lineup));
  const substitutedOut = new Set(Array.isArray(manager.substitutedOutIds) ? manager.substitutedOutIds : []);
  const existing = Array.isArray(manager.matchBench) ? manager.matchBench : [];
  const validExisting = [];
  for (const id of existing) {
    const player = team.squad.find((item) => item.id === id);
    if (player && !lineup.has(id) && !substitutedOut.has(id) && isPlayerAvailable(player) && !validExisting.includes(id)) {
      validExisting.push(id);
    }
  }
  const available = team.squad
    .filter((player) => !lineup.has(player.id) && !substitutedOut.has(player.id) && isPlayerAvailable(player) && !validExisting.includes(player.id))
    .sort(sortSquadForLineup);
  const bench = [...validExisting];
  if (!bench.some((id) => team.squad.find((player) => player.id === id)?.position === "GOL")) {
    const goalkeeper = available.find((player) => player.position === "GOL");
    if (goalkeeper) {
      bench.push(goalkeeper.id);
    }
  }
  for (const player of available) {
    if (bench.length >= size) {
      break;
    }
    if (!bench.includes(player.id)) {
      bench.push(player.id);
    }
  }
  return bench.slice(0, size);
}

function prepareMatchRoster(manager, room = null) {
  if (!manager?.teamId) {
    manager.matchBench = [];
    manager.matchStartingLineup = [];
    manager.matchMinutes = {};
    return;
  }
  manager.lineup = normalizeLineup(manager, manager.lineup);
  manager.matchStartingLineup = [...manager.lineup];
  manager.matchMinutes = {};
  manager.matchBench = matchBench(manager);
  manager.substitutionsUsed = 0;
  manager.substitutionWindowsUsed = 0;
  manager.tacticalPauseRemainingMs = tacticalPauseBudgetMs(room);
  manager.livePauseReady = false;
  manager.livePauseEditing = false;
  manager.livePauseWindowCounted = false;
  manager.substitutedOutIds = [];
}

function normalizeSubstitutionRequests(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  const seenIn = new Set();
  const seenOut = new Set();
  const substitutions = [];
  for (const item of value) {
    const outId = String(item?.outId || "").trim();
    const inId = String(item?.inId || "").trim();
    if (!outId || !inId || outId === inId || seenOut.has(outId) || seenIn.has(inId)) {
      continue;
    }
    seenOut.add(outId);
    seenIn.add(inId);
    substitutions.push({ outId, inId });
  }
  return substitutions.slice(0, MAX_SUBSTITUTIONS);
}

function applyMatchSubstitutions(room, manager, substitutions = [], options = {}) {
  const team = teamById.get(manager?.teamId);
  if (!team) {
    return { ok: false, error: "Time nao encontrado.", substitutions: [] };
  }
  manager.lineup = normalizeLineup(manager, manager.lineup);
  if (!Array.isArray(manager.matchBench) || !manager.matchBench.length) {
    manager.matchBench = matchBench(manager);
  }
  const currentLineup = [...manager.lineup];
  const bench = new Set(manager.matchBench);
  const substitutedOut = new Set(Array.isArray(manager.substitutedOutIds) ? manager.substitutedOutIds : []);
  const applied = [];
  const remainingSubs = MAX_SUBSTITUTIONS - Number(manager.substitutionsUsed || 0);
  if (substitutions.length > remainingSubs) {
    return { ok: false, error: `Voce so pode fazer mais ${remainingSubs} substituicao(oes).`, substitutions: [] };
  }
  const windowLimit = substitutionWindowLimit(room);
  if (options.countWindow && substitutions.length && Number(manager.substitutionWindowsUsed || 0) >= windowLimit) {
    return { ok: false, error: `Seu time ja usou as ${windowLimit} paradas de substituicao.`, substitutions: [] };
  }

  for (const substitution of substitutions) {
    const outIndex = currentLineup.indexOf(substitution.outId);
    const inPlayer = team.squad.find((player) => player.id === substitution.inId);
    const outPlayer = team.squad.find((player) => player.id === substitution.outId);
    if (outIndex < 0) {
      return { ok: false, error: "O jogador que vai sair precisa estar em campo.", substitutions: [] };
    }
    if (!bench.has(substitution.inId)) {
      return { ok: false, error: "O jogador que vai entrar precisa estar no banco relacionado.", substitutions: [] };
    }
    if (substitutedOut.has(substitution.inId)) {
      return { ok: false, error: "Jogador substituido nao pode voltar para a partida.", substitutions: [] };
    }
    if (!inPlayer || !outPlayer || !isPlayerAvailable(inPlayer)) {
      return { ok: false, error: "Substituicao invalida.", substitutions: [] };
    }
    currentLineup[outIndex] = substitution.inId;
    bench.delete(substitution.inId);
    substitutedOut.add(substitution.outId);
    applied.push({ outId: substitution.outId, inId: substitution.inId, outPlayer, inPlayer });
  }

  if (applied.length) {
    manager.lineup = currentLineup.slice(0, 11);
    manager.matchBench = Array.from(bench).slice(0, MATCH_BENCH_SIZE);
    manager.substitutedOutIds = Array.from(substitutedOut);
    manager.substitutionsUsed = Number(manager.substitutionsUsed || 0) + applied.length;
    if (options.countWindow) {
      manager.substitutionWindowsUsed = Number(manager.substitutionWindowsUsed || 0) + 1;
    }
    manager.lineupPositions = normalizeLineupPositions(manager, manager.lineupPositions);
  }

  return { ok: true, substitutions: applied };
}

function liveMatchByIndex(room, matchIndex) {
  return (room.liveRound?.matches || []).find((match) => Number(match.matchIndex) === Number(matchIndex));
}

function tacticalPauseBudgetMs(room) {
  const seconds = clamp(Number(room?.settings?.tacticalPauseSeconds ?? defaultTimings.tacticalPauseSeconds), 1, MAX_PHASE_SECONDS);
  return seconds * 1000;
}

function activeLivePauseManagers(room) {
  const activeIds = currentFixtureManagerIds(room);
  return humanManagers(room).filter((manager) => manager.teamId && activeIds.has(manager.id));
}

function managerLiveMatch(room, manager) {
  if (!manager?.teamId) {
    return null;
  }
  return (room.liveRound?.matches || []).find((match) => match.homeTeamId === manager.teamId || match.awayTeamId === manager.teamId) || null;
}

function ensureTacticalPauseBalance(room, manager) {
  const value = Number(manager.tacticalPauseRemainingMs);
  if (!Number.isFinite(value)) {
    manager.tacticalPauseRemainingMs = tacticalPauseBudgetMs(room);
  }
  return manager.tacticalPauseRemainingMs;
}

function canUseLivePauseWindow(room, manager) {
  return Number(manager.substitutionWindowsUsed || 0) < substitutionWindowLimit(room)
    && Number(manager.tacticalPauseRemainingMs || 0) > 0;
}

function consumeLivePauseWindow(room, manager) {
  if (manager.livePauseWindowCounted) {
    return { ok: true };
  }
  if (!canUseLivePauseWindow(room, manager)) {
    return { ok: false, error: "Seu time nao tem mais pausas ou tempo de alteracao." };
  }
  manager.substitutionWindowsUsed = Number(manager.substitutionWindowsUsed || 0) + 1;
  manager.livePauseWindowCounted = true;
  return { ok: true };
}

function startLivePauseSession(room, manager, matchIndex) {
  const now = Date.now();
  const activeManagers = activeLivePauseManagers(room);
  room.livePausedAt = now;
  room.livePauseLastTickAt = now;
  room.livePauseManagerId = manager.id;
  room.livePauseMatchIndex = matchIndex;

  for (const item of room.managers) {
    item.livePauseReady = true;
    item.livePauseEditing = false;
    item.livePauseWindowCounted = false;
  }

  for (const item of activeManagers) {
    ensureTacticalPauseBalance(room, item);
    const isRequester = item.id === manager.id;
    item.livePauseReady = !isRequester || !canUseLivePauseWindow(room, item);
    item.livePauseEditing = false;
    item.livePauseWindowCounted = false;
    if (isRequester && canUseLivePauseWindow(room, item)) {
      const consumed = consumeLivePauseWindow(room, item);
      item.livePauseReady = !consumed.ok;
      item.livePauseEditing = consumed.ok;
    }
  }
}

function setLivePauseReady(room, manager, ready) {
  if (!room.livePausedAt) {
    return { ok: false, error: "Nao ha pausa aberta." };
  }
  if (!managerLiveMatch(room, manager)) {
    return { ok: false, error: "Voce nao esta em jogo nesta rodada." };
  }
  tickLivePause(room, Date.now());
  if (ready) {
    manager.livePauseReady = true;
    manager.livePauseEditing = false;
    return { ok: true };
  }
  ensureTacticalPauseBalance(room, manager);
  const consumed = consumeLivePauseWindow(room, manager);
  if (!consumed.ok) {
    return consumed;
  }
  manager.livePauseReady = false;
  manager.livePauseEditing = true;
  return { ok: true };
}

function allLivePauseManagersReady(room) {
  const participants = activeLivePauseManagers(room);
  if (!participants.length) {
    return true;
  }
  return participants.every((manager) => manager.livePauseReady || Number(manager.tacticalPauseRemainingMs || 0) <= 0);
}

function tickLivePause(room, now = Date.now()) {
  if (!room.livePausedAt) {
    return false;
  }
  let changed = false;
  const lastTick = Number(room.livePauseLastTickAt || room.livePausedAt || now);
  const elapsed = Math.max(0, now - lastTick);
  room.livePauseLastTickAt = now;

  if (elapsed > 0) {
    for (const manager of activeLivePauseManagers(room)) {
      if (!manager.livePauseReady && manager.livePauseEditing) {
        const before = Number(manager.tacticalPauseRemainingMs || 0);
        const after = Math.max(0, before - elapsed);
        if (after !== before) {
          manager.tacticalPauseRemainingMs = after;
          changed = true;
        }
        if (after <= 0) {
          manager.livePauseReady = true;
          manager.livePauseEditing = false;
          addManagerNotification(manager, "tactic", "Tempo de pausa esgotado", "Seu tempo de ajustes nesta partida acabou e o jogo sera retomado quando todos estiverem prontos.", {
            priority: "high"
          });
          changed = true;
        }
      }
    }
  }

  if (allLivePauseManagersReady(room)) {
    finishLivePause(room);
    changed = true;
  }

  return changed;
}

function resetLivePauseTickAfterPersistence(room) {
  if (room?.phase === "live" && room.livePausedAt) {
    room.livePauseLastTickAt = Date.now();
  }
}

function publicLiveMinute(room) {
  if (!room.liveRound) {
    return 1;
  }
  return publicLiveRound(room, room.livePausedAt || Date.now()).matchMinute;
}

function appendSubstitutionEvents(room, manager, substitutions = [], minute = 46) {
  if (!substitutions.length || !room.liveRound) {
    return;
  }
  const team = teamById.get(manager.teamId);
  const match = (room.liveRound.matches || []).find((item) => item.homeTeamId === manager.teamId || item.awayTeamId === manager.teamId);
  if (!team || !match) {
    return;
  }
  const side = match.homeTeamId === manager.teamId ? "home" : "away";
  substitutions.forEach((substitution, index) => {
    match.events.push({
      matchIndex: match.matchIndex,
      minute: Math.max(1, Number(minute || 1)),
      type: "substitution",
      side,
      teamId: team.id,
      teamName: team.shortName,
      playerId: substitution.inId,
      outPlayerId: substitution.outId,
      inPlayerId: substitution.inId,
      player: substitution.inPlayer?.name || "",
      text: `${team.shortName}: sai ${substitution.outPlayer?.name || "jogador"}, entra ${substitution.inPlayer?.name || "jogador"}.`,
      secondOffset: 0
    });
  });
  match.events.sort((a, b) => a.minute - b.minute || eventPriority(a.type) - eventPriority(b.type));
}

function resumeLivePause(room) {
  if (!room.livePausedAt) {
    return;
  }
  finishLivePause(room);
}

function finishLivePause(room) {
  if (!room.livePausedAt) {
    return;
  }
  const pauseMs = Date.now() - Number(room.livePausedAt || Date.now());
  if (room.phaseStartedAt) {
    room.phaseStartedAt += pauseMs;
  }
  if (room.phaseEndsAt) {
    room.phaseEndsAt += pauseMs;
  }
  room.livePausedAt = 0;
  room.livePauseManagerId = "";
  room.livePauseMatchIndex = -1;
  room.livePauseLastTickAt = 0;
  for (const manager of room.managers) {
    manager.livePauseReady = false;
    manager.livePauseEditing = false;
    manager.livePauseWindowCounted = false;
  }
}

function normalizeLineupPositions(manager, requestedPositions = {}) {
  const team = teamById.get(manager?.teamId);
  if (!team) {
    return {};
  }
  const ids = normalizeLineup(manager, manager.lineup);
  const roles = formationRoles(manager?.plan?.formation || "433");
  const positions = requestedPositions && typeof requestedPositions === "object" ? requestedPositions : {};
  const normalized = {};

  ids.forEach((id, index) => {
    const player = team.squad.find((item) => item.id === id);
    const requested = positions[id] || {};
    const fallback = defaultLineupPosition(index, roles);
    const x = Number(requested.x);
    const y = Number(requested.y);
    normalized[id] = normalizePitchPosition(player, Number.isFinite(x) ? x : fallback.x, Number.isFinite(y) ? y : fallback.y);
  });

  return normalized;
}

function defaultLineupPosition(index, roles = []) {
  const role = roles[index] || "M";
  const sameRoleIndexes = roles
    .map((item, itemIndex) => ({ role: item, itemIndex }))
    .filter((item) => slotLine(item.role) === slotLine(role));
  const roleOrder = Math.max(0, sameRoleIndexes.findIndex((item) => item.itemIndex === index));
  const count = Math.max(1, sameRoleIndexes.length);
  const y = role === "G" ? 91 : slotLine(role) === "defense" ? 76 : slotLine(role) === "midfield" ? 52 : 25;
  const x = count === 1 ? 50 : 14 + (roleOrder * 72) / (count - 1);
  return { x, y };
}

function normalizePitchPosition(player, x, y) {
  if (player?.position === "GOL") {
    return { x: 50, y: 91 };
  }
  return {
    x: clampNumber(Math.round(Number(x) * 10) / 10, 6, 94),
    y: clampNumber(Math.round(Number(y) * 10) / 10, 8, 86)
  };
}

function normalizePenaltyTaker(manager, requestedId = "") {
  const team = teamById.get(manager?.teamId);
  if (!team) {
    return "";
  }
  const ids = new Set(normalizeLineup(manager, manager.lineup));
  const requested = String(requestedId || "");
  if (ids.has(requested)) {
    return requested;
  }
  return pickPenaltyTaker(lineupPlayers(manager))?.id || "";
}

function defaultLineup(teamId) {
  const team = teamById.get(teamId);
  if (!team) {
    return [];
  }
  ensureTeamSquadDepth(team);
  return preferredLineup(team);
}

function preferredLineup(team) {
  const roles = ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA"];
  const used = new Set();
  const lineup = [];
  for (const role of roles) {
    const player = team.squad
      .filter((item) => item.position === role && !used.has(item.id) && isPlayerAvailable(item))
      .sort(sortSquadForLineup)[0];
    if (player) {
      used.add(player.id);
      lineup.push(player.id);
    }
  }
  for (const player of [...team.squad].filter(isPlayerAvailable).sort(sortSquadForLineup)) {
    if (lineup.length >= 11) {
      break;
    }
    if (!used.has(player.id)) {
      used.add(player.id);
      lineup.push(player.id);
    }
  }
  return lineup.slice(0, 11);
}

function sortSquadForLineup(a, b) {
  return (
    b.quality + b.fitness * 0.08 + b.morale * 0.04 + (b.starter ? 3 : 0)
  ) - (
    a.quality + a.fitness * 0.08 + a.morale * 0.04 + (a.starter ? 3 : 0)
  );
}

function isPlayerAvailable(player) {
  return Boolean(player) && Number(player.suspendedRounds || 0) <= 0 && Number(player.injuredRounds || 0) <= 0;
}

function lineupPlayers(manager) {
  const team = teamById.get(manager?.teamId);
  if (!team) {
    return [];
  }
  const ids = normalizeLineup(manager, manager?.lineup);
  const positions = normalizeLineupPositions(manager, manager?.lineupPositions);
  return ids
    .map((id) => {
      const player = team.squad.find((item) => item.id === id);
      return player ? { ...player, lineupPosition: positions[id] } : null;
    })
    .filter(Boolean);
}

function lineupPower(players, formation = "433") {
  const totals = { attack: 0, midfield: 0, defense: 0 };
  const weights = { attack: 0, midfield: 0, defense: 0 };
  const counts = { attack: 0, midfield: 0, defense: 0 };
  const slots = formationRoles(formation);
  let goalkeepers = 0;
  let outOfPosition = 0;
  let severeOutOfPosition = 0;
  let fitnessTotal = 0;
  let fitnessCount = 0;
  let tiredCount = 0;
  let exhaustedCount = 0;

  players.forEach((player, index) => {
    const slotRole = roleFromLineupPosition(player, slots[index] || naturalRole(player.position));
    const natural = naturalRole(player.position);
    const fit = roleFit(natural, slotRole);
    const fitness = Number(player.fitness || 100);
    const fitnessFactor = natural === "G" ? 1 : fitnessPerformanceFactor(fitness);
    const score = (Number(player.quality || 40) + Number(player.morale || 70) * 0.04 + playerProfileMatchBonus(player, slotRole)) * fit * fitnessFactor;
    const line = slotLine(slotRole);
    if (natural === "G") {
      goalkeepers += 1;
    } else {
      counts[line] += 1;
      fitnessTotal += fitness;
      fitnessCount += 1;
      if (fitness < 80) tiredCount += 1;
      if (fitness < 60) exhaustedCount += 1;
    }
    if (natural !== slotRole && !(natural === "Z" && slotRole === "L") && !(natural === "L" && slotRole === "Z")) {
      outOfPosition += 1;
    }
    if (isSevereRoleMismatch(natural, slotRole)) {
      severeOutOfPosition += 1;
    }
    totals[line] += score;
    weights[line] += 1;
  });

  const avgFitness = fitnessCount ? fitnessTotal / fitnessCount : 100;
  const defenseGap = Math.max(0, 3 - counts.defense);
  const midfieldGap = Math.max(0, 2 - counts.midfield);
  const attackGap = Math.max(0, 1 - counts.attack);
  const attackOverload = Math.max(0, counts.attack - 4);
  const midfieldOverload = Math.max(0, counts.midfield - 6);
  const defenseOverload = Math.max(0, counts.defense - 6);
  const goalkeeperPenalty = goalkeepers === 1 ? 0 : Math.abs(goalkeepers - 1) * 0.42;
  const fatiguePenalty = Math.max(0, 80 - avgFitness) / 95 + tiredCount * 0.035 + exhaustedCount * 0.08;
  const structureRisk = defenseGap * 0.75
    + midfieldGap * 0.62
    + attackGap * 0.34
    + attackOverload * 0.5
    + midfieldOverload * 0.28
    + defenseOverload * 0.22
    + outOfPosition * 0.16
    + severeOutOfPosition * 0.34
    + goalkeeperPenalty
    + fatiguePenalty * 1.4;

  const attackMultiplier = clampNumber(1
    - midfieldGap * 0.2
    - attackOverload * 0.12
    - outOfPosition * 0.035
    - severeOutOfPosition * 0.045
    - fatiguePenalty * 0.85
    - goalkeeperPenalty * 0.25, 0.25, 1.05);
  const midfieldMultiplier = clampNumber(1
    - midfieldGap * 0.24
    - defenseGap * 0.08
    - attackOverload * 0.12
    - outOfPosition * 0.045
    - severeOutOfPosition * 0.06
    - fatiguePenalty * 0.95
    - goalkeeperPenalty * 0.3, 0.24, 1.04);
  const defenseMultiplier = clampNumber(1
    - defenseGap * 0.28
    - midfieldGap * 0.14
    - attackOverload * 0.13
    - outOfPosition * 0.04
    - severeOutOfPosition * 0.09
    - fatiguePenalty
    - goalkeeperPenalty * 0.7, 0.18, 1.05);

  return {
    attack: linePowerScore(totals.attack, weights.attack, 3, 8),
    midfield: linePowerScore(totals.midfield, weights.midfield, 3, 7),
    defense: linePowerScore(totals.defense, weights.defense, 5, 7),
    counts,
    goalkeepers,
    outOfPosition,
    severeOutOfPosition,
    avgFitness,
    tiredCount,
    exhaustedCount,
    structureRisk,
    injuryRisk: clampNumber(fatiguePenalty * 8 + exhaustedCount * 0.8 + severeOutOfPosition * 0.35, 0, 12),
    cardRisk: clampNumber(Math.max(0, 4 - counts.midfield) * 0.8 + attackOverload * 0.45 + fatiguePenalty * 3 + severeOutOfPosition * 0.35, 0, 12),
    attackMultiplier,
    midfieldMultiplier,
    defenseMultiplier
  };
}

function linePowerScore(total, weight, expected, emptyScore = 8) {
  if (!weight) {
    return emptyScore;
  }
  const density = clampNumber(weight / expected, 0.18, 1.18);
  return (total / weight) * density;
}

function fitnessPerformanceFactor(fitness = 100) {
  const value = clampNumber(Number(fitness || 100), 1, 100);
  if (value >= 90) return 1;
  if (value >= 80) return 0.94 + (value - 80) * 0.006;
  if (value >= 70) return 0.86 + (value - 70) * 0.008;
  if (value >= 60) return 0.75 + (value - 60) * 0.011;
  if (value >= 45) return 0.58 + (value - 45) * 0.011;
  return clampNumber(0.38 + value * 0.004, 0.38, 0.56);
}

function isSevereRoleMismatch(natural, slotRole) {
  if (natural === "G" || slotRole === "G") {
    return natural !== slotRole;
  }
  if ((natural === "Z" || natural === "L") && slotRole === "A") {
    return true;
  }
  if (natural === "A" && (slotRole === "Z" || slotRole === "L")) {
    return true;
  }
  return false;
}

function playerProfileMatchBonus(player, slotRole) {
  const market = player?.market || {};
  const traits = Array.isArray(player?.traits) ? player.traits : [];
  let bonus = market.topWorld ? 3.5 : market.star ? 1.8 : 0;
  if (slotRole === "G" && traits.includes("Ref")) bonus += 1.2;
  if ((slotRole === "Z" || slotRole === "L") && (traits.includes("Des") || traits.includes("Mar"))) bonus += 1;
  if (slotRole === "M" && (traits.includes("Pas") || traits.includes("Arm") || traits.includes("Vis"))) bonus += 1;
  if (slotRole === "A" && (traits.includes("Fin") || traits.includes("Vel") || traits.includes("Dri"))) bonus += 1;
  return bonus;
}

function roleFromLineupPosition(player, fallbackRole) {
  if (naturalRole(player.position) === "G") {
    return "G";
  }
  const y = Number(player.lineupPosition?.y);
  if (!Number.isFinite(y)) {
    return fallbackRole;
  }
  if (y <= 33) {
    return "A";
  }
  if (y <= 66) {
    return "M";
  }
  return naturalRole(player.position) === "L" ? "L" : "Z";
}

function formationRoles(formation = "433") {
  const roles = {
    balanced: ["G", "L", "Z", "Z", "L", "M", "M", "M", "A", "A", "A"],
    offensive: ["G", "L", "Z", "Z", "L", "M", "M", "A", "A", "A", "A"],
    defensive: ["G", "L", "Z", "Z", "L", "M", "M", "M", "M", "A", "A"],
    compact: ["G", "L", "Z", "Z", "L", "M", "M", "M", "M", "A", "A"],
    "433": ["G", "L", "Z", "Z", "L", "M", "M", "M", "A", "A", "A"],
    "433d": ["G", "L", "Z", "Z", "L", "M", "M", "M", "A", "A", "A"],
    "433o": ["G", "L", "Z", "Z", "L", "M", "M", "M", "A", "A", "A"],
    "442": ["G", "L", "Z", "Z", "L", "M", "M", "M", "M", "A", "A"],
    "442d": ["G", "L", "Z", "Z", "L", "M", "M", "M", "M", "A", "A"],
    "352": ["G", "Z", "Z", "Z", "M", "M", "M", "M", "M", "A", "A"],
    "343": ["G", "Z", "Z", "Z", "M", "M", "M", "M", "A", "A", "A"],
    "4231": ["G", "L", "Z", "Z", "L", "M", "M", "M", "M", "M", "A"],
    "4141": ["G", "L", "Z", "Z", "L", "M", "M", "M", "M", "M", "A"],
    "451": ["G", "L", "Z", "Z", "L", "M", "M", "M", "M", "M", "A"],
    "532": ["G", "L", "Z", "Z", "Z", "L", "M", "M", "M", "A", "A"],
    "541": ["G", "L", "Z", "Z", "Z", "L", "M", "M", "M", "M", "A"],
    "424": ["G", "L", "Z", "Z", "L", "M", "M", "A", "A", "A", "A"],
    "3421": ["G", "Z", "Z", "Z", "M", "M", "M", "M", "A", "A", "A"],
    "3412": ["G", "Z", "Z", "Z", "M", "M", "M", "M", "M", "A", "A"],
    "4312": ["G", "L", "Z", "Z", "L", "M", "M", "M", "M", "A", "A"],
    "4222": ["G", "L", "Z", "Z", "L", "M", "M", "M", "M", "A", "A"],
    "4132": ["G", "L", "Z", "Z", "L", "M", "M", "M", "M", "A", "A"],
    "523": ["G", "L", "Z", "Z", "Z", "L", "M", "M", "A", "A", "A"],
    "5212": ["G", "L", "Z", "Z", "Z", "L", "M", "M", "M", "A", "A"],
    "361": ["G", "Z", "Z", "Z", "M", "M", "M", "M", "M", "M", "A"],
    attack10: ["G", "A", "A", "A", "A", "A", "A", "A", "A", "A", "A"]
  };
  return roles[formation] || roles["433"];
}

function naturalRole(position) {
  if (position === "GOL") return "G";
  if (position === "ZAG") return "Z";
  if (position === "LD" || position === "LE") return "L";
  if (position === "ATA" || position === "PD" || position === "PE") return "A";
  return "M";
}

function slotLine(role) {
  if (role === "A") return "attack";
  if (role === "G" || role === "Z" || role === "L") return "defense";
  return "midfield";
}

function roleFit(natural, slotRole) {
  if (natural === slotRole) return 1;
  if (natural === "G" || slotRole === "G") return 0.12;
  if ((natural === "Z" || natural === "L") && (slotRole === "Z" || slotRole === "L")) return 0.82;
  if ((natural === "M" && slotRole !== "G") || (slotRole === "M" && natural !== "G")) return 0.62;
  return 0.42;
}

function pickScorer(players) {
  const candidates = players.filter((player) => ["ATA", "PD", "PE", "MEI"].includes(player.position));
  return pickWeighted(candidates.length ? candidates : players);
}

function pickAssist(players, scorerId) {
  const candidates = players.filter((player) => player.id !== scorerId && ["MEI", "MC", "PD", "PE", "LD", "LE"].includes(player.position));
  return Math.random() < 0.72 ? pickWeighted(candidates.length ? candidates : players) : null;
}

function pickPenaltyTaker(players, preferredId = "") {
  const preferred = players.find((player) => player.id === preferredId);
  if (preferred) {
    return preferred;
  }
  return [...players]
    .filter((player) => ["ATA", "PD", "PE", "MEI", "MC"].includes(player.position))
    .sort((a, b) => b.quality - a.quality || b.morale - a.morale)[0]
    || pickWeighted(players);
}

function pickAny(players) {
  return players.length ? players[Math.floor(Math.random() * players.length)] : null;
}

function pickTiredPlayer(players) {
  const candidates = (players || []).filter(Boolean);
  if (!candidates.length) {
    return null;
  }
  const weights = candidates.map((player) => {
    const fitness = Number(player.fitness || 100);
    const age = Number(player.age || 24);
    const keeperDiscount = naturalRole(player.position) === "G" ? 0.35 : 1;
    return Math.max(1, ((110 - fitness) * (110 - fitness)) / 90 + Math.max(0, age - 29) * 1.5) * keeperDiscount;
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = Math.random() * total;
  for (let index = 0; index < candidates.length; index += 1) {
    roll -= weights[index];
    if (roll <= 0) {
      return candidates[index];
    }
  }
  return candidates[0];
}

function injurySeverity(player, power = {}) {
  const fitness = Number(player?.fitness || 100);
  const age = Number(player?.age || 24);
  const seriousChance = clampNumber(0.04 + Math.max(0, 65 - fitness) * 0.006 + Math.max(0, age - 31) * 0.012 + Number(power.injuryRisk || 0) * 0.004, 0.02, 0.32);
  if (Math.random() < seriousChance) {
    return "serious";
  }
  return fitness < 60 ? "muscle" : "minor";
}

function pickWeighted(players) {
  if (!players.length) {
    return null;
  }
  const total = players.reduce((sum, player) => sum + player.quality, 0);
  let roll = Math.random() * total;
  for (const player of players) {
    roll -= player.quality;
    if (roll <= 0) {
      return player;
    }
  }
  return players[0];
}

function weightedChoice(weightedItems) {
  const total = weightedItems.reduce((sum, [, weight]) => sum + Math.max(0, Number(weight || 0)), 0);
  let roll = Math.random() * total;
  for (const [value, weight] of weightedItems) {
    roll -= Math.max(0, Number(weight || 0));
    if (roll <= 0) {
      return value;
    }
  }
  return weightedItems[0]?.[0];
}

function defaultPlan() {
  return {
    formation: "balanced",
    style: "possession",
    focus: "balance",
    intensity: 3
  };
}

function matchPlan(manager) {
  const base = normalizePlan(manager?.plan);
  if (!manager?.halftimePlan) {
    return base;
  }
  return normalizePlan({
    ...base,
    ...manager.halftimePlan
  });
}

function aiPlan(manager, room) {
  const team = teamById.get(manager.teamId);
  if (!team) {
    return defaultPlan();
  }

  const tableRow = room.standings?.[manager.teamId];
  const needsPoints = tableRow && tableRow.played > 0 && tableRow.points / tableRow.played < 1.2;
  const strongAttack = team.attack >= team.defense + 3;
  const strongDefense = team.defense >= team.attack + 3;

  return {
    formation: needsPoints || strongAttack ? "offensive" : strongDefense ? "compact" : "balanced",
    style: strongAttack ? "direct" : strongDefense ? "counter" : "possession",
    focus: needsPoints ? "attack" : strongDefense ? "defense" : "balance",
    intensity: needsPoints ? 4 : 3
  };
}

function performanceSnapshot(room, manager) {
  const row = room.standings?.[manager.teamId] || null;
  const team = teamById.get(manager.teamId);
  const division = team?.division || "A";
  const table = sortedStandings(room).filter((item) => (item.team?.division || "A") === division);
  const position = table.findIndex((item) => item.teamId === manager.teamId) + 1 || 20;
  const defaultExpectedPosition = expectedTeamPosition(manager.teamId);
  const goalProfile = seasonGoalProfile(manager, team, defaultExpectedPosition);
  const competitionPressure = competitionGoalPressureProfile(room, manager, team);
  const recentMatch = latestMatchForManager(room, manager);
  const recentResult = matchResultForTeam(recentMatch, manager.teamId);
  const expectedPosition = goalProfile.expectedPosition;
  const played = Number(row?.played || 0);
  const ppg = played ? Number(row.points || 0) / played : 1.1;
  const minimumPpg = goalProfile.minimumPpg;
  const reputation = Number(manager.reputation || 50);
  const score = clampNumber(
    reputation + ppg * 9 + (expectedPosition - position) * 1.7 + Number(row?.goalDifference || 0) * 0.4,
    15,
    105
  );
  return {
    row,
    position,
    expectedPosition,
    defaultExpectedPosition,
    ppg,
    minimumPpg,
    score,
    goalId: goalProfile.id,
    goalLabel: goalProfile.label,
    goalPressure: clampNumber((goalProfile.pressure + competitionPressure.pressure) / 2, 0.7, 1.55),
    goalTolerance: goalProfile.tolerance,
    competitionAmbitionGap: competitionPressure.averageGap,
    recentMatch,
    recentResult
  };
}

function expectedTeamPosition(teamId) {
  const division = teamById.get(teamId)?.division || "A";
  const ranking = teams
    .filter((team) => (team.division || "A") === division)
    .sort((a, b) => teamPower(b) - teamPower(a) || a.name.localeCompare(b.name));
  return ranking.findIndex((team) => team.id === teamId) + 1 || 20;
}

function teamPower(team) {
  return team.attack * 0.34 + team.midfield * 0.33 + team.defense * 0.33 + team.morale * 0.08 + Number(team.financialPower || 1) * 0.2;
}

function divisionTierLabel(division) {
  return { A: "1a", B: "2a", C: "3a", D: "4a" }[division] || "1a";
}

function publicJobOffers(room, viewer, options = {}) {
  if (room.settings?.coachChanges === "no") {
    return [];
  }

  if (!viewer || viewer.isBot || room.phase === "setup" || room.phase === "lobby" || room.phase === "live") {
    return [];
  }

  if (!options.ignoreDelay && !viewer.teamId && Number(viewer.nextOfferRound || 0) > Number(room.currentRound || 0)) {
    return [];
  }

  const snapshot = performanceSnapshot(room, viewer);
  const viewerScore = viewer.teamId ? snapshot.score : clampNumber(Number(viewer.reputation || 42) + 8, 25, 70);
  const rowsByTeam = new Map();
  const rowsByDivision = sortedStandingsByDivision(room);
  for (const rows of Object.values(rowsByDivision)) {
    rows.forEach((row, index) => rowsByTeam.set(row.teamId, { ...row, position: index + 1 }));
  }
  const expectedPositions = new Map();
  const teamsByDivision = new Map();
  for (const team of teams.filter((item) => !item.stateOnly)) {
    const division = team.division || "A";
    if (!teamsByDivision.has(division)) {
      teamsByDivision.set(division, []);
    }
    teamsByDivision.get(division).push(team);
  }
  for (const [division, divisionTeams] of teamsByDivision.entries()) {
    divisionTeams
      .sort((a, b) => teamPower(b) - teamPower(a) || a.name.localeCompare(b.name))
      .forEach((team, index) => expectedPositions.set(team.id, index + 1));
  }
  const cheapManagerScore = (manager, row, expectedPosition) => {
    if (!manager) {
      return 42;
    }
    const position = Number(row?.position || expectedPosition || 20);
    const played = Number(row?.played || 0);
    const ppg = played ? Number(row?.points || 0) / played : 1.1;
    return clampNumber(
      Number(manager.reputation || 50) + ppg * 9 + (Number(expectedPosition || 20) - position) * 1.7 + Number(row?.goalDifference || 0) * 0.4,
      15,
      105
    );
  };

  const offers = teams
    .filter((team) => !team.stateOnly && team.id !== viewer.teamId)
    .map((team) => {
      const owner = currentTeamManager(room, team.id);
      const row = rowsByTeam.get(team.id);
      const expectedPosition = expectedPositions.get(team.id) || expectedTeamPosition(team.id);
      const ownerScore = cheapManagerScore(owner, row, expectedPosition);
      const ownerPpg = Number(row?.played || 0) ? Number(row?.points || 0) / Number(row.played || 1) : 1.1;
      const minimumPpg = expectedPosition <= 4 ? 1.64 : expectedPosition <= 8 ? 1.36 : expectedPosition <= 12 ? 1.08 : expectedPosition <= 16 ? 0.86 : 0.68;
      const ownerUnderPressure = owner?.isBot
        || !owner
        || (row?.played >= 6 && (row.position > expectedPosition + 5 || ownerPpg < minimumPpg));
      const humanSwap = owner && !owner.isBot && owner.id !== viewer.id;
      const ambitionGap = viewerScore - ownerScore;
      const deterministicNoise = ((room.currentRound || 1) * 7 + team.id.length * 3 + viewer.id.length) % 12;
      const interest = viewerScore
        + (ownerUnderPressure ? 22 : 0)
        + (humanSwap ? 6 : 0)
        + deterministicNoise
        - teamPower(team) * 0.56;
      const available = !humanSwap || ambitionGap >= 8 || ownerUnderPressure;
      return {
        team,
        owner,
        row,
        expectedPosition,
        ownerUnderPressure,
        humanSwap,
        interest,
        available
      };
    })
    .filter((offer) => offer.available && (viewer.teamId ? offer.interest >= 38 : offer.interest >= 26))
    .sort((a, b) => b.interest - a.interest || teamPower(b.team) - teamPower(a.team))
    .slice(0, 12);

  if (!offers.length && !viewer.teamId) {
    return teams
      .filter((team) => team.id !== viewer.previousTeamId)
      .sort((a, b) => teamPower(a) - teamPower(b))
      .slice(0, 8)
      .map((team, index) => publicJobOffer(team, currentTeamManager(room, team.id), rowsByTeam.get(team.id), index + 1, "Reconstruir carreira"));
  }

  return offers.map((offer, index) => publicJobOffer(
    offer.team,
    offer.owner,
    offer.row,
    index + 1,
    offer.humanSwap ? "Quer trocar o comando" : offer.ownerUnderPressure ? "Diretoria pressionada" : "Boa reputacao"
  ));
}

function publicJobOffer(team, owner, row, index, reason) {
  return {
    id: `${team.id}-${index}`,
    teamId: team.id,
    teamName: team.name,
    shortName: team.shortName,
    city: team.city,
    colors: team.colors,
    position: row?.position || expectedTeamPosition(team.id),
    points: row?.points || 0,
    currentManagerName: owner?.isBot ? "" : owner?.managerName || "",
    currentManagerIsHuman: Boolean(owner && !owner.isBot),
    budget: team.budget,
    divisionKey: team.division || "A",
    division: `${divisionTierLabel(team.division || "A")}. div.`,
    reason
  };
}

function publicStandingsByCompetition(room, standingsByDivision) {
  const stageRows = (stage, division, teamIds = null, group = null) => publicStageRows(room, stageStandings(room, stage, division, teamIds), group);
  const serieCState = room.competitionState?.serieC || {};
  const serieDRows = (room.competitionState?.serieD?.groups || [])
    .flatMap((group) => stageRows("serie-d-group", "D", group.teamIds, group));

  const byCompetition = {
    "brasileirao-a": stageRows("serie-a-league", "A").length ? stageRows("serie-a-league", "A") : standingsByDivision.A || [],
    "brasileirao-b": stageRows("serie-b-league", "B").length ? stageRows("serie-b-league", "B") : standingsByDivision.B || [],
    "brasileirao-c": serieCState.phase2Generated && Array.isArray(serieCState.phase2Groups) && serieCState.phase2Groups.length
      ? serieCState.phase2Groups.flatMap((group) => stageRows("serie-c-phase2", "C", group.teamIds, group))
      : stageRows("serie-c-first", "C"),
    "brasileirao-d": serieDRows.length ? serieDRows : standingsByDivision.D || []
  };
  for (const competition of publicCompetitions(room).filter((item) => item.familyId !== "brasileirao")) {
    if (!competition?.id || competition.type === "cup") {
      byCompetition[competition?.id || ""] = [];
      continue;
    }
    if (Array.isArray(competition.groups) && competition.groups.length) {
      byCompetition[competition.id] = competition.groups.flatMap((group) => stageRows(competition.stage, "", group.teamIds, group));
    } else if (competition.stage) {
      byCompetition[competition.id] = stageRows(competition.stage, "", competition.teamIds || null);
    }
  }
  return byCompetition;
}

function publicStageRows(room, rows, group = null) {
  return rows.map((row) => ({
    ...row,
    groupId: group?.id || "",
    groupName: group?.name || "",
    team: publicTeamBrief(row.team || teamById.get(row.teamId)),
    manager: publicManagerBrief(currentTeamManager(room, row.teamId) || room.managers.find((manager) => manager.teamId === row.teamId || manager.id === row.managerId))
  }));
}

function publicSchedule(room, viewer) {
  const teamId = viewer?.teamId || viewer?.previousTeamId || "";
  if (!teamId) {
    return [];
  }

  const start = new Date(room.createdAt || Date.now());
  start.setFullYear(Number(room.settings?.seasonStart || start.getFullYear()));
  start.setHours(16, 0, 0, 0);
  const matchRows = room.fixtures
    .flatMap((fixture) => (fixture.matches || [])
      .filter((match) => match.homeTeamId === teamId || match.awayTeamId === teamId)
      .map((match) => {
        const date = new Date(start);
        date.setDate(start.getDate() + (fixture.round - 1) * 7);
        const homeTeam = teamById.get(match.homeTeamId);
        const awayTeam = teamById.get(match.awayTeamId);
        const played = match.homeGoals !== null && match.homeGoals !== undefined;
        return {
          round: fixture.round,
          date: date.toISOString(),
          homeTeamId: match.homeTeamId,
          awayTeamId: match.awayTeamId,
          homeTeamName: homeTeam?.shortName || homeTeam?.name || "",
          awayTeamName: awayTeam?.shortName || awayTeam?.name || "",
          homeTeamColors: homeTeam?.colors || [],
          awayTeamColors: awayTeam?.colors || [],
          score: played ? `${match.homeGoals}x${match.awayGoals}` : "x",
          competition: competitionNameForMatch(match)
            || fixture.competitionName
            || `Brasileirao Serie ${teamById.get(teamId)?.division || "A"}`,
          crowd: played ? Number(match.crowd || Math.round((homeTeam?.capacity || 12000) * (0.42 + ((fixture.round % 5) * 0.06)))) : "",
          revenue: played ? String(match.revenue || "") : ""
        };
      }));
  const windowRows = publicTransferWindows(room).map((window) => {
    const date = new Date(start);
    date.setDate(start.getDate() + Math.max(0, window.round - 1) * 7 - 2);
    return {
      type: "transfer-window",
      round: window.round,
      date: date.toISOString(),
      homeTeamId: "",
      awayTeamId: "",
      homeTeamName: `Janela ${window.index}/${window.total}`,
      awayTeamName: window.active ? "Aberta" : window.completed ? "Encerrada" : "Programada",
      homeTeamColors: [],
      awayTeamColors: [],
      score: window.active ? "aberta" : window.completed ? "ok" : "-",
      competition: "Janela de Transferencias",
      crowd: "",
      revenue: ""
    };
  });
  return [...matchRows, ...windowRows].sort((a, b) => new Date(a.date) - new Date(b.date));
}

function publicTransferWindows(room) {
  const rounds = transferWindowRounds(room);
  const completed = new Set(Array.isArray(room.completedTransferWindowRounds) ? room.completedTransferWindowRounds.map(Number) : []);
  return rounds.map((round, index) => ({
    index: index + 1,
    total: rounds.length,
    round,
    active: room.phase === "market" && Number(room.currentRound || 0) === round,
    completed: completed.has(round)
  }));
}

function publicRoom(room, viewerManagerId, options = {}) {
  const now = Date.now();
  const viewer = room.managers.find((manager) => manager.id === viewerManagerId);
  syncFixtureManagers(room);
  const currentFixture = room.fixtures[room.currentRound - 1] || null;
  const lastResult = room.results.at(-1) || null;
  const viewerDivision = teamById.get(viewer?.teamId || viewer?.previousTeamId || "")?.division || "A";
  const standingsByDivision = sortedStandingsByDivision(room);
  const missing = missingManagers(room);
  const selectedTeams = new Set(room.managers.map((manager) => manager.teamId).filter(Boolean));
  const seasonYear = Number(room.settings?.seasonStart || room.seasonYear || 2026);
  const view = String(options.view || "").toLowerCase();
  const includeCompetitionDetails = view === "tabelas" || view === "ligas";
  const includeJobOffers = view === "jobs" || (viewer && !viewer.teamId);
  const includeAllTeamSquads = view === "procura" || view === "search" || room.phase === "market";
  const detailedTeamIds = new Set([viewer?.teamId, viewer?.previousTeamId].filter(Boolean));
  addViewerFixtureTeamIds(detailedTeamIds, currentFixture, viewer);
  addViewerFixtureTeamIds(detailedTeamIds, lastResult, viewer);
  if (includeAllTeamSquads) {
    for (const team of teams.filter((item) => !item.stateOnly)) {
      ensureYouthAcademyForTeam(team, seasonYear, 10);
    }
  } else {
    for (const teamId of detailedTeamIds) {
      const team = teamById.get(teamId);
      if (team && !team.stateOnly) {
        ensureYouthAcademyForTeam(team, seasonYear, 10);
      }
    }
  }
  const remainingMs = room.pausedAt
    ? Math.max(0, (room.phaseEndsAt || room.pausedAt) - room.pausedAt)
    : Math.max(0, (room.phaseEndsAt || now) - now);

  return {
    code: room.code,
    saveName: room.saveName || room.code,
    updatedAt: room.updatedAt || room.createdAt || "",
    manualSavedAt: room.manualSavedAt || "",
    unsavedChanges: roomHasUnsavedChanges(room),
    phase: room.phase,
    phaseLabel: phaseLabels[room.phase] || room.phase,
    seasonYear,
    settings: room.settings,
    hostManagerId: room.hostManagerId,
    humanManagerCount: humanManagers(room).length,
    canStart: room.phase === "setup"
      ? isLocalRoom(room) || allHumans(room, (manager) => manager.ready && manager.teamId && manager.coachName)
      : isLocalRoom(room) || humanManagers(room).length >= 2,
    currentRound: room.currentRound,
    totalRounds: room.fixtures.length,
    remainingMs,
    paused: Boolean(room.pausedAt),
    livePaused: Boolean(room.livePausedAt),
    livePauseManagerId: room.livePauseManagerId || "",
    livePauseMatchIndex: Number(room.livePauseMatchIndex ?? -1),
    missingManagers: missing.map((manager) => ({
      id: manager.id,
      managerName: manager.managerName,
      teamName: manager.teamId ? teamById.get(manager.teamId)?.name : ""
    })),
    viewer: viewer ? publicManager(viewer, room) : null,
    managers: humanManagers(room).map((manager) => publicManagerBrief(manager)),
    availableTeams: teams.filter((team) => !team.stateOnly).map((team) => publicAvailableTeam(team, {
      includeSquad: includeAllTeamSquads || detailedTeamIds.has(team.id),
      selectedTeams,
      viewer
    })),
    currentFixture: currentFixture ? publicFixture(currentFixture, viewer) : null,
    liveRound: room.phase === "live" || room.phase === "halftime" ? publicLiveRound(room, now, viewer) : null,
    lastResult: lastResult ? publicFixture(lastResult, viewer) : null,
    schedule: publicSchedule(room, viewer),
    transferWindows: publicTransferWindows(room),
    jobOffers: includeJobOffers ? publicJobOffers(room, viewer) : [],
    viewerDivision,
    competitions: publicCompetitions(room, {
      includeExtras: includeCompetitionDetails,
      includeMatches: includeCompetitionDetails
    }),
    standings: standingsByDivision[viewerDivision] || [],
    standingsByDivision,
    standingsByCompetition: includeCompetitionDetails
      ? publicStandingsByCompetition(room, standingsByDivision)
      : {},
    lastSeasonSummary: room.lastSeasonSummary || null,
    seasonSummaries: Array.isArray(room.seasonSummaries) ? room.seasonSummaries : [],
    eventLog: room.eventLog.slice(-24).map(publicEvent)
  };
}

function addViewerFixtureTeamIds(target, fixture, viewer) {
  if (!fixture?.matches?.length) {
    return;
  }
  const viewerTeamIds = new Set([viewer?.teamId, viewer?.previousTeamId].filter(Boolean));
  const match = fixture.matches.find((item) => viewerTeamIds.has(item.homeTeamId) || viewerTeamIds.has(item.awayTeamId)) || fixture.matches[0];
  if (match?.homeTeamId) target.add(match.homeTeamId);
  if (match?.awayTeamId) target.add(match.awayTeamId);
}

function publicAvailableTeam(team, options = {}) {
  const viewer = options.viewer || null;
  const selectedTeams = options.selectedTeams || new Set();
  const includeSquad = Boolean(options.includeSquad);
  const summary = {
    id: team.id,
    name: team.name,
    shortName: team.shortName,
    badgeText: team.badgeText,
    country: team.country || "Brasil",
    city: team.city,
    stadium: team.stadium,
    capacity: Number(team.capacity || 0),
    colors: team.colors || [],
    attack: Number(team.attack || 0),
    midfield: Number(team.midfield || 0),
    defense: Number(team.defense || 0),
    morale: Number(team.morale || 0),
    strength: Number(team.strength || team.attack || 0),
    budget: Number(team.budget || 0),
    financialPower: Number(team.financialPower || team.budget || 0),
    ticketPrice: Number(team.ticketPrice || defaultTicketPrice(team)),
    division: team.division || "A",
    stateUf: team.stateUf || "",
    stateName: team.stateName || "",
    stateLevel: team.stateLevel || "",
    available: !selectedTeams.has(team.id) || viewer?.teamId === team.id
  };

  if (includeSquad) {
    summary.squad = team.squad || [];
    summary.youthAcademy = team.youthAcademy || [];
  }

  return summary;
}

function publicEvent(event) {
  return {
    ...event,
    message: String(event.message || "")
      .replaceAll(`Tecnico ${"I"}${"A"}`, "Tecnico Rival")
      .replaceAll(`tecnicos ${"I"}${"A"}`, "tecnicos rivais")
      .replaceAll(`${"I"}${"A"} `, "")
  };
}

function roomHasUnsavedChanges(room) {
  if (!room.manualSavedAt || !room.updatedAt) {
    return false;
  }
  return new Date(room.updatedAt).getTime() - new Date(room.manualSavedAt).getTime() > 500;
}

function publicNotifications(notifications = []) {
  return (Array.isArray(notifications) ? notifications : []).slice(0, 12).map((notification) => ({
    id: String(notification.id || ""),
    kind: String(notification.kind || "info"),
    title: String(notification.title || "Notificacao"),
    body: String(notification.body || ""),
    at: notification.at || "",
    round: Number(notification.round || 0),
    teamIds: Array.isArray(notification.teamIds) ? notification.teamIds.filter(Boolean).slice(0, 8) : [],
    priority: notification.priority || "normal",
    read: Boolean(notification.read)
  }));
}

function publicManager(manager, room = null) {
  if (!manager) {
    return {
      id: "",
      managerName: "",
      coachName: "",
      teamId: "",
      teamName: "",
      teamColors: [],
      online: false,
      ready: false,
      marketReady: false,
      acknowledgedResults: false,
      isBot: false,
      careerStatus: "unemployed",
      previousTeamId: "",
      seasonGoal: "",
      seasonGoalLabel: "",
      competitionGoals: {},
      reputation: 50,
      boardConfidence: 80,
      fanConfidence: 80,
      badRun: 0,
      firedAt: "",
      dismissalReason: "",
      notifications: [],
      nextOfferRound: 0,
      adjustReady: false,
      lineup: [],
      matchBench: [],
      substitutionsUsed: 0,
      substitutionWindowsUsed: 0,
      tacticalPauseRemainingMs: 0,
      tacticalPauseTotalMs: tacticalPauseBudgetMs(room),
      livePauseReady: false,
      livePauseEditing: false,
      maxSubstitutions: MAX_SUBSTITUTIONS,
      maxSubstitutionWindows: substitutionWindowLimit(room),
      lineupPositions: {},
      lineupCount: 0,
      penaltyTakerId: "",
      hasPlan: false
    };
  }

  const team = manager.teamId ? teamById.get(manager.teamId) : null;
  return {
    id: manager.id,
    managerName: manager.managerName,
    coachName: manager.coachName,
    teamId: manager.teamId,
    teamName: team?.name || "",
    teamColors: team?.colors || [],
    online: manager.online,
    ready: manager.ready,
    marketReady: Boolean(manager.marketReady),
    acknowledgedResults: manager.acknowledgedResults,
    isBot: Boolean(manager.isBot),
    careerStatus: manager.careerStatus || (manager.teamId ? "employed" : "unemployed"),
    previousTeamId: manager.previousTeamId || "",
    seasonGoal: manager.seasonGoal || normalizeSeasonGoal("", team),
    seasonGoalLabel: seasonGoalLabel(manager.seasonGoal, team),
    competitionGoals: normalizeCompetitionGoals(room, manager, team, manager.competitionGoals),
    reputation: Math.round(Number(manager.reputation || 50)),
    boardConfidence: Math.round(managerBoardConfidence(manager, team)),
    fanConfidence: Math.round(managerFanConfidence(manager, team)),
    badRun: Number(manager.badRun || 0),
    firedAt: manager.firedAt || "",
    dismissalReason: manager.dismissalReason || "",
    dismissedCount: Number(manager.dismissedCount || 0),
    notifications: publicNotifications(manager.notifications),
    nextOfferRound: Number(manager.nextOfferRound || 0),
    adjustReady: Boolean(manager.adjustReady),
    lineup: manager.lineup || [],
    matchBench: room?.phase === "live" || room?.phase === "halftime"
      ? (Array.isArray(manager.matchBench) ? manager.matchBench : [])
      : matchBench(manager),
    substitutionsUsed: Number(manager.substitutionsUsed || 0),
    substitutionWindowsUsed: Number(manager.substitutionWindowsUsed || 0),
    tacticalPauseRemainingMs: Math.max(0, Math.round(Number(manager.tacticalPauseRemainingMs || 0))),
    tacticalPauseTotalMs: tacticalPauseBudgetMs(room),
    livePauseReady: Boolean(manager.livePauseReady),
    livePauseEditing: Boolean(manager.livePauseEditing),
    maxSubstitutions: MAX_SUBSTITUTIONS,
    maxSubstitutionWindows: substitutionWindowLimit(room),
    lineupPositions: normalizeLineupPositions(manager, manager.lineupPositions),
    lineupCount: manager.lineup?.length || 0,
    penaltyTakerId: manager.penaltyTakerId || "",
    hasPlan: Boolean(manager.plan)
  };
}

function publicManagerBrief(manager) {
  if (!manager) {
    return {
      id: "",
      managerName: "",
      coachName: "",
      teamId: "",
      teamName: "",
      online: false,
      ready: false,
      marketReady: false,
      isBot: false
    };
  }
  const team = manager.teamId ? teamById.get(manager.teamId) : null;
  return {
    id: manager.id,
    managerName: manager.isBot ? "" : manager.managerName,
    coachName: manager.isBot ? "" : manager.coachName,
    teamId: manager.teamId,
    teamName: team?.name || "",
    online: Boolean(manager.online),
    ready: Boolean(manager.ready),
    marketReady: Boolean(manager.marketReady),
    isBot: Boolean(manager.isBot)
  };
}

function viewerUf(viewer) {
  const team = teamById.get(viewer?.teamId || viewer?.previousTeamId || "");
  return String(inferTeamUf(team) || "").toUpperCase();
}

function viewerStateUfForFixture(viewer, matches = [], fixture = {}) {
  const directUf = viewerUf(viewer);
  if (directUf) {
    return directUf;
  }
  const teamId = viewer?.teamId || viewer?.previousTeamId || "";
  if (!teamId) {
    return "";
  }
  const ownMatch = matches.find((match) => match.homeTeamId === teamId || match.awayTeamId === teamId);
  return String(ownMatch?.stateUf || stateUfFromCompetitionId(ownMatch?.competitionId || fixture.competitionId) || "").toUpperCase();
}

function stateCompetitionPrefixForViewer(viewer, matches = [], fixture = {}) {
  const uf = viewerStateUfForFixture(viewer, matches, fixture);
  return uf ? `estadual-${uf.toLowerCase()}-` : "";
}

function stateLevelFromCompetitionId(competitionId = "") {
  const match = String(competitionId || "").match(/^estadual-[a-z]{2}-([ab])$/i);
  return match ? match[1].toUpperCase() : "";
}

function stateUfFromCompetitionId(competitionId = "") {
  const match = String(competitionId || "").match(/^estadual-([a-z]{2})-[ab]$/i);
  return match ? match[1].toUpperCase() : "";
}

function matchDisplayDivision(match = {}, fixture = {}, fallbackTeam = null) {
  return stateLevelFromCompetitionId(match.competitionId || fixture.competitionId)
    || String(match.stateLevel || "").toUpperCase()
    || match.division
    || fallbackTeam?.division
    || "A";
}

function filterMatchesForViewerCompetition(matches = [], fixture = {}, viewer = null) {
  const firstMatch = matches[0] || fixture.matches?.[0] || {};
  const family = fixture.familyId || competitionFamilyForMatch({ ...firstMatch, competitionId: fixture.competitionId || firstMatch.competitionId }).familyId;
  if (family !== "estaduais") {
    return matches;
  }
  const uf = viewerStateUfForFixture(viewer, matches, fixture);
  const prefix = stateCompetitionPrefixForViewer(viewer, matches, fixture);
  if (!prefix) {
    return matches;
  }
  const filtered = matches.filter((match) => {
    const competitionId = String(match.competitionId || fixture.competitionId || "").toLowerCase();
    const matchUf = String(match.stateUf || stateUfFromCompetitionId(competitionId) || "").toUpperCase();
    return competitionId.startsWith(prefix) || matchUf === uf;
  });
  return filtered.length ? filtered : [];
}

function publicFixture(fixture, viewer = null) {
  const visibleMatches = filterMatchesForViewerCompetition(fixture.matches || [], fixture, viewer);
  const firstMatch = visibleMatches?.[0] || fixture.matches?.[0] || {};
  const family = competitionFamilyForMatch({ ...firstMatch, competitionId: fixture.competitionId || firstMatch.competitionId });
  return {
    round: fixture.round,
    competitionId: firstMatch.competitionId || fixture.competitionId || "",
    competitionName: firstMatch.competitionName || fixture.competitionName || competitionNameForMatch(firstMatch),
    familyId: fixture.familyId || family.familyId,
    familyName: fixture.familyName || family.familyName,
    competitionRound: fixture.competitionRound || fixture.round,
    stage: fixture.stage || firstMatch.stage || "",
    groupId: fixture.groupId || firstMatch.groupId || "",
    playedAt: fixture.playedAt || "",
    matches: visibleMatches.map((match) => ({
      ...match,
      homeTeamName: teamById.get(match.homeTeamId)?.name || match.homeTeamName || "",
      awayTeamName: teamById.get(match.awayTeamId)?.name || match.awayTeamName || "",
      homeTeamColors: teamById.get(match.homeTeamId)?.colors || match.homeTeamColors || [],
      awayTeamColors: teamById.get(match.awayTeamId)?.colors || match.awayTeamColors || [],
      division: matchDisplayDivision(match, fixture, teamById.get(match.homeTeamId)),
      stateLevel: match.stateLevel || stateLevelFromCompetitionId(match.competitionId || fixture.competitionId),
      stateUf: match.stateUf || stateUfFromCompetitionId(match.competitionId || fixture.competitionId)
    }))
  };
}

function publicLiveRound(room, now, viewer = null) {
  if (!room.liveRound) {
    return null;
  }
  const visibleLiveMatches = filterMatchesForViewerCompetition(room.liveRound.matches || [], room.liveRound, viewer);
  const clockNow = room.livePausedAt || now;
  const half = Number(room.liveHalf || 1);
  const duration = liveHalfDuration(room);
  const durationMs = duration * 1000;
  const elapsedMs = room.phase === "halftime"
    ? durationMs
    : Math.max(0, Math.min(durationMs, clockNow - Number(room.phaseStartedAt || clockNow)));
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const progress = durationMs > 0 ? elapsedMs / durationMs : 1;
  const halfMinutes = half === 1 ? 45 : 45 + room.liveRound.secondHalfAdded;
  const halfElapsedMinute = Math.max(1, Math.min(halfMinutes, Math.floor(progress * halfMinutes) + 1));
  const clockSecond = elapsedSeconds;
  const matchMinute = room.phase === "halftime"
    ? 45
    : half === 1
      ? Math.max(1, Math.min(45, halfElapsedMinute))
      : Math.max(46, Math.min(90 + room.liveRound.secondHalfAdded, 45 + halfElapsedMinute));
  const period = room.phase === "halftime" ? "intervalo" : half === 1 ? "1o tempo" : "2o tempo";
  const visibleEvents = visibleLiveMatches
    .flatMap((match) => match.events.map((event) => ({
      ...event,
      homeTeamName: match.homeTeamName,
      awayTeamName: match.awayTeamName,
      division: matchDisplayDivision(match, room.liveRound)
    })))
    .filter((event) => event.minute <= matchMinute)
    .sort((a, b) => b.minute - a.minute)
    .slice(0, 22);
  const matches = visibleLiveMatches.map((match) => {
    const visible = match.events.filter((event) => event.minute <= matchMinute);
    const impactful = visible.filter((event) => ["goal", "penalty-goal", "penalty-miss", "yellow", "red", "injury", "substitution"].includes(event.type));
    return {
      ...match,
      homeTeamName: teamById.get(match.homeTeamId)?.name || match.homeTeamName || "",
      awayTeamName: teamById.get(match.awayTeamId)?.name || match.awayTeamName || "",
      homeTeamColors: teamById.get(match.homeTeamId)?.colors || match.homeTeamColors || [],
      awayTeamColors: teamById.get(match.awayTeamId)?.colors || match.awayTeamColors || [],
      division: matchDisplayDivision(match, room.liveRound),
      stateLevel: match.stateLevel || stateLevelFromCompetitionId(match.competitionId || room.liveRound.competitionId),
      stateUf: match.stateUf || stateUfFromCompetitionId(match.competitionId || room.liveRound.competitionId),
      homeGoalsNow: visible.filter((event) => event.side === "home" && (event.type === "goal" || event.type === "penalty-goal")).length,
      awayGoalsNow: visible.filter((event) => event.side === "away" && (event.type === "goal" || event.type === "penalty-goal")).length,
      visibleEvents: (impactful.length ? impactful : visible)
        .sort((a, b) => b.minute - a.minute || eventPriority(a.type) - eventPriority(b.type))
        .slice(0, 3)
    };
  });
  const firstVisibleMatch = visibleLiveMatches[0] || room.liveRound.matches?.[0] || {};
  const visibleFamily = competitionFamilyForMatch({
    ...firstVisibleMatch,
    competitionId: firstVisibleMatch.competitionId || room.liveRound.competitionId
  });

  return {
    round: room.liveRound.round,
    competitionId: firstVisibleMatch.competitionId || room.liveRound.competitionId || "",
    competitionName: firstVisibleMatch.competitionName || room.liveRound.competitionName || "Campeonato Brasileiro",
    familyId: room.liveRound.familyId || visibleFamily.familyId,
    familyName: room.liveRound.familyName || visibleFamily.familyName,
    competitionRound: room.liveRound.competitionRound || room.liveRound.round,
    stage: room.liveRound.stage || "",
    groupId: room.liveRound.groupId || "",
    durationSeconds: duration,
    elapsedSeconds,
    clockSecond,
    progress,
    matchMinute,
    period,
    half,
    firstHalfAdded: room.liveRound.firstHalfAdded,
    secondHalfAdded: room.liveRound.secondHalfAdded,
    paused: Boolean(room.livePausedAt),
    pauseManagerId: room.livePauseManagerId || "",
    pauseMatchIndex: Number(room.livePauseMatchIndex ?? -1),
    pauseParticipants: activeLivePauseManagers(room).map((manager) => ({
      id: manager.id,
      managerName: manager.managerName,
      teamId: manager.teamId,
      ready: Boolean(manager.livePauseReady),
      editing: Boolean(manager.livePauseEditing),
      remainingMs: Math.max(0, Math.round(Number(manager.tacticalPauseRemainingMs || 0)))
    })),
    matches,
    events: visibleEvents
  };
}

function requireManager(room, managerId) {
  return room.managers.find((manager) => manager.id === managerId);
}

function markSeen(room, managerId) {
  if (!managerId) {
    return false;
  }
  const manager = room.managers.find((item) => item.id === managerId);
  if (!manager) {
    return false;
  }
  manager.lastSeen = Date.now();
  manager.online = true;
  return true;
}

function refreshOnline(room, now) {
  let changed = false;
  for (const manager of room.managers) {
    if (manager.isBot) {
      if (!manager.online) {
        changed = true;
      }
      manager.online = true;
      manager.lastSeen = now;
      continue;
    }

    const online = now - Number(manager.lastSeen || 0) < ONLINE_WINDOW_MS;
    if (manager.online !== online) {
      manager.online = online;
      changed = true;
    }
  }
  return changed;
}

function missingManagers(room) {
  if (!room.requiredManagerIds.length) {
    return [];
  }
  return room.requiredManagerIds
    .map((id) => room.managers.find((manager) => manager.id === id))
    .filter((manager) => manager && !manager.online);
}

function allManagers(room, predicate) {
  return room.managers.length > 0 && room.managers.every(predicate);
}

function allActiveFixtureHumansReady(room, predicate) {
  const activeIds = currentFixtureManagerIds(room);
  const managers = humanManagers(room).filter((manager) => manager.teamId && activeIds.has(manager.id));
  return managers.length === 0 || managers.every(predicate);
}

function allHumans(room, predicate) {
  const humans = humanManagers(room);
  return humans.length > 0 && humans.every(predicate);
}

function humanManagers(room) {
  return room.managers.filter((manager) => !manager.isBot);
}

function hasUnemployedHuman(room) {
  return humanManagers(room).some((manager) => !manager.teamId);
}

function isLocalRoom(room) {
  return room.settings?.mode === "local" || room.settings?.mode === "solo" || room.settings?.maxPlayers === 1;
}

function transferWindowRounds(room) {
  const settings = normalizeSettings(room.settings || {});
  if (settings.marketMode === "free") {
    return [];
  }
  const totalRounds = Math.max(1, Number(room.fixtures?.length || room.totalRounds || 1));
  const firstRound = totalRounds <= 2 ? totalRounds : Math.max(2, Math.ceil(totalRounds * 0.12));
  const availableRounds = Math.max(1, totalRounds - firstRound + 1);
  const windowCount = clamp(
    Math.round(Number(settings.transferWindowCount || defaultTimings.transferWindowCount)),
    1,
    Math.min(8, availableRounds)
  );
  const lastRound = Math.max(firstRound, Math.min(totalRounds, Math.floor(totalRounds * 0.92)));
  const rounds = new Set();

  if (windowCount === 1) {
    rounds.add(firstRound);
  } else {
    for (let index = 0; index < windowCount; index += 1) {
      const ratio = index / Math.max(1, windowCount - 1);
      rounds.add(clamp(Math.round(firstRound + (lastRound - firstRound) * ratio), firstRound, lastRound));
    }
  }

  let fallbackIndex = 0;
  while (rounds.size < windowCount && fallbackIndex < totalRounds * 2) {
    rounds.add(clamp(firstRound + fallbackIndex, firstRound, totalRounds));
    fallbackIndex += 1;
  }

  return [...rounds].sort((a, b) => a - b).slice(0, windowCount);
}

function addTransferWindowSpread(rounds, count, start, end) {
  if (count <= 0) {
    return;
  }
  const safeStart = Math.max(1, Math.round(start));
  const safeEnd = Math.max(safeStart, Math.round(end));
  if (count === 1) {
    rounds.add(safeStart);
    return;
  }
  for (let index = 0; index < count; index += 1) {
    const ratio = index / Math.max(1, count - 1);
    rounds.add(clamp(Math.round(safeStart + (safeEnd - safeStart) * ratio), safeStart, safeEnd));
  }
}

function isTransferWindowRound(room) {
  const currentRound = Math.max(1, Math.round(Number(room.currentRound || 1)));
  return transferWindowRounds(room).includes(currentRound);
}

function shouldOpenTransferWindow(room) {
  if (!isTransferWindowRound(room)) {
    return false;
  }
  const currentRound = Math.max(1, Math.round(Number(room.currentRound || 1)));
  const completed = new Set(Array.isArray(room.completedTransferWindowRounds) ? room.completedTransferWindowRounds.map(Number) : []);
  if (completed.has(currentRound)) {
    return false;
  }
  return humanManagers(room).some((manager) => manager.teamId);
}

function marketIsOpen(room) {
  const settings = normalizeSettings(room.settings || {});
  if (settings.marketMode === "free") {
    return !["live", "setup", "lobby", "seasonSummary", "finished"].includes(room.phase);
  }
  return room.phase === "market";
}

function allMarketManagersReady(room) {
  const managers = humanManagers(room).filter((manager) => manager.teamId);
  return managers.length > 0 && managers.every((manager) => manager.marketReady);
}

function normalizeSettings(settings = {}) {
  const mode = settings.mode === "local" || settings.mode === "solo" ? "local" : "online";
  const maxPlayers = mode === "local" ? 1 : clamp(Number(settings.maxPlayers || 4), 2, 4);
  const legacyPhaseSeconds = settings.phaseSeconds === undefined || settings.phaseSeconds === null
    ? undefined
    : Number(settings.phaseSeconds);
  const minimum = mode === "local" ? 0 : MIN_PHASE_SECONDS;
  const matchSpeed = matchSpeeds[settings.matchSpeed] ? settings.matchSpeed : defaultTimings.matchSpeed;
  const noHumanSpeed = matchSpeeds[settings.noHumanSpeed] ? settings.noHumanSpeed : matchSpeed;
  const marketMode = mode === "local" && settings.marketMode === "free" ? "free" : "windows";

  const normalized = {
    maxPlayers,
    mode,
    setupSeconds: clamp(Number(settings.setupSeconds ?? legacyPhaseSeconds ?? defaultTimings.setupSeconds), minimum, MAX_PHASE_SECONDS),
    goalSeconds: clamp(Number(settings.goalSeconds ?? defaultTimings.goalSeconds), minimum, MAX_PHASE_SECONDS),
    planningSeconds: clamp(Number(settings.planningSeconds ?? legacyPhaseSeconds ?? defaultTimings.planningSeconds), minimum, MAX_PHASE_SECONDS),
    halftimeSeconds: clamp(Number(settings.halftimeSeconds ?? defaultTimings.halftimeSeconds), minimum, MAX_PHASE_SECONDS),
    resultsSeconds: clamp(Number(settings.resultsSeconds ?? legacyPhaseSeconds ?? defaultTimings.resultsSeconds), minimum, MAX_PHASE_SECONDS),
    tacticalPauseSeconds: clamp(Number(settings.tacticalPauseSeconds ?? defaultTimings.tacticalPauseSeconds), minimum, MAX_PHASE_SECONDS),
    marketSeconds: clamp(Number(settings.marketSeconds ?? defaultTimings.marketSeconds), minimum, MAX_PHASE_SECONDS),
    transferWindowCount: clamp(Math.round(Number(settings.transferWindowCount ?? defaultTimings.transferWindowCount)), 1, 8),
    marketMode,
    pauseCount: clamp(Number(settings.pauseCount ?? defaultTimings.pauseCount), 1, 5),
    matchSpeed,
    noHumanSpeed,
    seasonStart: clamp(Number(settings.seasonStart || 2026), 2022, 2035),
    salarySystem: settings.salarySystem === "weekly" ? "weekly" : "monthly",
    strengthSystem: settings.strengthSystem === "classic" ? "classic" : "individual",
    autoSave: settings.autoSave === "round" ? "round" : "none",
    penalties: settings.penalties === "yes" ? "yes" : "no",
    coachChanges: settings.coachChanges === "no" ? "no" : "yes",
    halftimeWindow: settings.halftimeWindow === "no" ? "no" : "yes",
    contractWarning: settings.contractWarning === "yes" ? "yes" : "no",
    auction: optionFlag(settings.auction, true),
    contracts: optionFlag(settings.contracts, true),
    sounds: optionFlag(settings.sounds, true),
    homeHighlight: optionFlag(settings.homeHighlight, true),
    showNoHumanLeagues: optionFlag(settings.showNoHumanLeagues, false),
    hideNational: optionFlag(settings.hideNational, false),
    hideStates: optionFlag(settings.hideStates, false),
    hideRegionals: optionFlag(settings.hideRegionals, false),
    groupStates: optionFlag(settings.groupStates, false),
    privateRoom: optionFlag(settings.privateRoom, true),
    requireSameManagers: optionFlag(settings.requireSameManagers, true)
  };
  normalized.phaseSeconds = normalized.planningSeconds;
  normalized.matchDurationSeconds = matchSpeeds[normalized.matchSpeed].seconds;
  normalized.noHumanMatchDurationSeconds = matchSpeeds[normalized.noHumanSpeed].seconds;
  return normalized;
}

function optionFlag(value, fallback) {
  if (value === undefined || value === null || value === "") {
    return fallback ? "yes" : "no";
  }
  return value === true || value === "true" || value === "yes" || value === "on" || value === 1 || value === "1" ? "yes" : "no";
}

function substitutionWindowLimit(room) {
  return clamp(Number(room?.settings?.pauseCount ?? defaultTimings.pauseCount), 1, 5);
}

function phaseDuration(room, phase) {
  const settings = normalizeSettings(room.settings || {});
  if (phase === "setup") {
    return settings.setupSeconds + (isLocalRoom(room) ? 0 : settings.goalSeconds);
  }
  if (phase === "planning") {
    return settings.planningSeconds;
  }
  if (phase === "halftime") {
    if (!liveFixtureHasHumanTeam(room)) {
      return 0;
    }
    if (settings.halftimeWindow === "no") {
      return 0;
    }
    return Math.max(MIN_PHASE_SECONDS, settings.halftimeSeconds || defaultTimings.halftimeSeconds);
  }
  if (phase === "results") {
    return settings.resultsSeconds;
  }
  if (phase === "market") {
    return Math.max(MIN_PHASE_SECONDS, settings.marketSeconds || defaultTimings.marketSeconds);
  }
  if (phase === "live") {
    return liveFixtureHasHumanTeam(room) ? settings.matchDurationSeconds : settings.noHumanMatchDurationSeconds;
  }
  return 0;
}

function liveFixtureHasHumanTeam(room) {
  const fixture = room.fixtures?.[Math.max(0, Number(room.currentRound || 1) - 1)];
  const humanTeamIds = new Set(humanManagers(room).map((manager) => manager.teamId).filter(Boolean));
  if (!fixture?.matches?.length || !humanTeamIds.size) {
    return false;
  }
  return fixture.matches.some((match) => humanTeamIds.has(match.homeTeamId) || humanTeamIds.has(match.awayTeamId));
}

function cleanName(value) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 28) || "Jogador";
}

function cleanSaveName(value) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 34);
}

function pushLog(room, message) {
  room.eventLog.push({
    at: new Date().toISOString(),
    message
  });
  room.eventLog = room.eventLog.slice(-80);
  room.updatedAt = new Date().toISOString();
}

function makeId(prefix) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

function makeRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  do {
    code = Array.from({ length: 5 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  } while (rooms.has(code));
  return code;
}

function clamp(value, min, max) {
  const number = Number.isFinite(value) ? Math.round(value) : min;
  return Math.max(min, Math.min(max, number));
}

function clampNumber(value, min, max) {
  const number = Number.isFinite(value) ? value : min;
  return Math.max(min, Math.min(max, number));
}

function poisson(lambda) {
  const limit = Math.exp(-lambda);
  let product = 1;
  let count = 0;
  do {
    count += 1;
    product *= Math.random();
  } while (product > limit);
  return Math.min(8, count - 1);
}

function describeIntensity(home, away) {
  const average = (Number(home) + Number(away)) / 2;
  if (average >= 4.5) {
    return "muito alto";
  }
  if (average >= 3.5) {
    return "forte";
  }
  if (average <= 2) {
    return "controlado";
  }
  return "moderado";
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) {
      throw new Error("Payload muito grande.");
    }
  }

  if (!raw) {
    return {};
  }

  return JSON.parse(raw);
}

function sendJson(res, status, payload) {
  res.errorMessage = payload?.error || "";
  res.logContentType = "application/json; charset=utf-8";
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

async function saveRoom(room, options = {}) {
  const now = new Date().toISOString();
  room.updatedAt = now;
  if (options.manual || !room.manualSavedAt) {
    room.manualSavedAt = now;
  }
  room.teamState = snapshotTeamState();
  await writeFile(join(saveDir, `${room.code}.json`), JSON.stringify(room, null, 2));
}

function snapshotTeamState() {
  return teams.map((team) => {
    const base = {
      forceSystemVersion: FORCE_SYSTEM_VERSION,
      id: team.id,
      division: team.division || "A",
      budget: team.budget,
      financialPower: team.financialPower,
      ticketPrice: team.ticketPrice,
      capacity: team.capacity
    };
    if (team.stateOnly) {
      return { ...base, stateOnly: true };
    }
    return {
      ...base,
      youthAcademy: team.youthAcademy,
      squad: team.squad
    };
  });
}

function restoreTeamState(teamState) {
  if (!Array.isArray(teamState)) {
    return;
  }
  for (const saved of teamState) {
    const team = teamById.get(saved.id);
    if (!team) {
      continue;
    }
    team.division = saved.division || team.division || "A";
    team.budget = Number(saved.budget ?? team.budget);
    team.financialPower = Number(saved.financialPower ?? team.financialPower ?? teamTemplateById.get(team.id)?.budget ?? 1);
    team.ticketPrice = Number(saved.ticketPrice ?? team.ticketPrice ?? defaultTicketPrice(team));
    team.capacity = Number(saved.capacity ?? team.capacity);
    if (Array.isArray(saved.squad) && saved.squad.length) {
      team.squad = saved.squad;
    }
    team.youthAcademy = Array.isArray(saved.youthAcademy)
      ? saved.youthAcademy.map((player, index) => normalizeYouthPlayer(team, player, index, Number(saved.seasonYear || 2026)))
      : [];
    const squadAverage = averageSquadQualityServer(team);
    for (const [index, player] of team.squad.entries()) {
      const knownPosition = knownPlayerPositions.get(playerNameKey(player.name));
      if (knownPosition) {
        player.position = knownPosition;
      }
      player.fitness = clamp(Number(player.fitness || 90), 1, 100);
      player.morale = clamp(Number(player.morale || team.morale || 70), 1, 100);
      player.gamesInRow = Number(player.gamesInRow || 0);
      player.yellowCards = Number(player.yellowCards || 0);
      player.suspendedRounds = Number(player.suspendedRounds || 0);
      player.injuredRounds = Number(player.injuredRounds || 0);
      player.salary = Number(player.salary || 0);
      ensurePlayerMetadata(team, player, index, squadAverage);
    }
    if (Number(saved.forceSystemVersion || 0) < FORCE_SYSTEM_VERSION) {
      rebalanceSquadToTeamStrength(team);
    } else {
      refreshCalculatedTeamStrength(team);
    }
    if (!team.stateOnly) {
      ensureYouthAcademyForTeam(team, Number(saved.seasonYear || 2026), 10);
    }
  }
}

function resetTeamStateForNewCareer() {
  teams.forEach((team, index) => {
    const template = teamTemplateById.get(team.id) || team;
    team.division = template.division || "A";
    team.capacity = Number(template.capacity || team.capacity || 12000);
    team.financialPower = Number(template.budget || team.financialPower || 1);
    team.budget = STARTING_CASH_MILLIONS;
    team.ticketPrice = defaultTicketPrice(template);
    team.squad = makeSquad({ ...template, budget: STARTING_CASH_MILLIONS }, index).map((player) => ({
      ...player,
      salary: 0
    }));
    ensureTeamSquadDepth(team);
    rebalanceSquadToTeamStrength(team);
    team.youthAcademy = [];
    if (!team.stateOnly) {
      ensureYouthAcademyForTeam(team, 2026, 10);
    }
  });
}

function defaultTicketPrice(team) {
  const division = team?.division || "A";
  const divisionBase = { A: 48, B: 38, C: 30, D: 24 }[division] ?? 34;
  const power = Number(team?.financialPower || team?.budget || 2);
  return clamp(Math.round(divisionBase + Math.min(16, power * 0.8)), 18, 90);
}

function applyReferenceSquadsToTeams() {
  teams.forEach((team, index) => {
    if (referenceSquads[team.id]) {
      team.squad = makeSquad(team, index);
    }
  });
}

async function loadEditorData() {
  try {
    const raw = await readFile(editorDataFile, "utf8");
    const data = JSON.parse(raw);
    const forceSystemVersion = Number(data.forceSystemVersion || 0);
    if (!Array.isArray(data.teams)) {
      return;
    }
    for (const saved of data.teams) {
      const team = teamById.get(saved.id);
      if (!team) {
        continue;
      }
      const patch = { ...saved };
      if (patch.strength === undefined) {
        patch.strength = team.strength || editorStrengthFromTeam(team);
        delete patch.attack;
        delete patch.midfield;
        delete patch.defense;
        delete patch.morale;
      }
      updateEditableTeam(team, patch);
      if (Array.isArray(saved.squad) && saved.squad.length) {
        team.squad = saved.squad.map((player, index) => normalizeEditablePlayer(team, player, index));
      }
      if (forceSystemVersion < FORCE_SYSTEM_VERSION) {
        rebalanceSquadToTeamStrength(team);
      } else {
        refreshCalculatedTeamStrength(team);
      }
      syncEditableTeamTemplate(team);
      syncReferenceSquadFromEditable(team);
      ensureTeamSquadDepth(team);
    }
    recalculateBrazilDivisionsByStrength(teams);
    for (const team of teams) {
      syncEditableTeamTemplate(team);
    }
  } catch {
    // Editor data is optional; fresh installs start from bundled defaults.
  }
}

async function saveEditorData() {
  const payload = {
    forceSystemVersion: FORCE_SYSTEM_VERSION,
    updatedAt: new Date().toISOString(),
    teams: teams.map((team) => ({
      id: team.id,
      name: team.name,
      shortName: team.shortName,
      badgeText: team.badgeText || "",
      country: team.country || "Brasil",
      city: team.city,
      stadium: team.stadium,
      capacity: team.capacity,
      colors: team.colors,
      strength: editorStrengthFromTeam(team),
      attack: team.attack,
      midfield: team.midfield,
      defense: team.defense,
      morale: team.morale,
      division: team.division,
      financialPower: team.financialPower,
      squad: team.squad
    }))
  };
  await writeFile(editorDataFile, JSON.stringify(payload, null, 2));
}

function syncEditableTeamTemplate(team) {
  const previous = teamTemplateById.get(team.id) || {};
  teamTemplateById.set(team.id, {
    ...previous,
    id: team.id,
    name: team.name,
    shortName: team.shortName,
    badgeText: team.badgeText || "",
    country: team.country || previous.country || "Brasil",
    city: team.city,
    stadium: team.stadium,
    capacity: team.capacity,
    colors: team.colors,
    strength: editorStrengthFromTeam(team),
    attack: team.attack,
    midfield: team.midfield,
    defense: team.defense,
    morale: team.morale,
    budget: Number(team.financialPower || previous.budget || 1),
    division: team.division || previous.division || "A",
    serieDGroupId: team.serieDGroupId || previous.serieDGroupId,
    serieDGroupName: team.serieDGroupName || previous.serieDGroupName,
    serieDOrder: Number.isFinite(Number(team.serieDOrder)) ? team.serieDOrder : previous.serieDOrder
  });
}

function syncReferenceSquadFromEditable(team) {
  referenceSquads[team.id] = (team.squad || []).map((player, index) => ({
    number: Number(player.number || index + 1),
    name: player.name,
    position: player.position,
    side: player.side || "",
    age: Number(player.age || 24),
    quality: Number(player.quality || 60),
    salary: Number(player.salary || 0),
    starter: Boolean(player.starter),
    potentialStars: Number(player.potentialStars || 0),
    developmentYears: Number(player.developmentYears || 0),
    traits: Array.isArray(player.traits) ? player.traits.slice(0, 3) : undefined,
    market: player.market && typeof player.market === "object" ? { ...player.market } : undefined
  }));
}

function publicEditorTeam(team) {
  refreshCalculatedTeamStrength(team);
  return {
    id: team.id,
    name: team.name,
    shortName: team.shortName,
    badgeText: team.badgeText || "",
    country: team.country || "Brasil",
    city: team.city,
    stadium: team.stadium,
    capacity: Number(team.capacity || 0),
    colors: team.colors || [],
    strength: editorStrengthFromTeam(team),
    attack: Number(team.attack || 0),
    midfield: Number(team.midfield || 0),
    defense: Number(team.defense || 0),
    morale: Number(team.morale || 0),
    division: team.division || "A",
    financialPower: Number(team.financialPower || team.budget || 1),
    squad: (team.squad || []).map((player) => ({ ...player }))
  };
}

function updateEditableTeam(team, patch = {}) {
  team.name = cleanName(patch.name || team.name || "Clube");
  team.shortName = cleanName(patch.shortName || team.shortName || team.name).slice(0, 24);
  team.badgeText = cleanName(patch.badgeText || team.badgeText || team.shortName || team.name).slice(0, 4).toUpperCase();
  team.country = cleanName(patch.country || team.country || "Brasil").slice(0, 32);
  team.city = cleanName(patch.city || team.city || "Brasil");
  team.stadium = cleanName(patch.stadium || team.stadium || "Estadio");
  team.capacity = clamp(Math.round(Number(patch.capacity ?? team.capacity ?? 12000)), 500, 120000);
  if (patch.strength !== undefined) {
    applyEditorStrengthToTeam(team, patch.strength);
  } else {
    team.attack = clamp(Math.round(Number(patch.attack ?? team.attack ?? 60)), 30, 99);
    team.midfield = clamp(Math.round(Number(patch.midfield ?? team.midfield ?? 60)), 30, 99);
    team.defense = clamp(Math.round(Number(patch.defense ?? team.defense ?? 60)), 30, 99);
    team.morale = clamp(Math.round(Number(patch.morale ?? team.morale ?? 70)), 20, 99);
    team.strength = editorStrengthFromTeam(team);
  }
  team.division = ["A", "B", "C", "D"].includes(String(patch.division || team.division || "A").toUpperCase())
    ? String(patch.division || team.division || "A").toUpperCase()
    : "D";
  team.financialPower = clampNumber(Number(patch.financialPower ?? team.financialPower ?? team.budget ?? 1), 0.1, 80);
  if (Array.isArray(patch.colors)) {
    team.colors = patch.colors.slice(0, 2).map((color, index) => sanitizeHexColor(color, index === 0 ? "#111111" : "#ffffff"));
  }
}

function upsertEditablePlayer(team, patch = {}) {
  const squad = Array.isArray(team.squad) ? team.squad : [];
  const existing = squad.find((player) => player.id === patch.id);
  const index = existing ? squad.indexOf(existing) : squad.length;
  const player = normalizeEditablePlayer(team, {
    ...existing,
    ...patch,
    id: existing?.id || patch.id || `${team.id}-editor-${Date.now().toString(36)}`
  }, index);
  if (existing) {
    squad[index] = player;
  } else {
    squad.push(player);
  }
  team.squad = squad;
  return player;
}

function normalizeEditablePlayer(team, patch = {}, index = 0) {
  const position = normalizeEditablePosition(patch.position);
  const quality = clamp(Math.round(Number(patch.quality ?? patch.force ?? 60)), 0, 99);
  const player = {
    id: String(patch.id || `${team.id}-${index + 1}`),
    number: clamp(Math.round(Number(patch.number ?? index + 1)), 1, 99),
    name: cleanName(patch.name || `Jogador ${index + 1}`),
    position,
    side: ["E", "D"].includes(String(patch.side || "").toUpperCase()) ? String(patch.side).toUpperCase() : "",
    age: clamp(Math.round(Number(patch.age ?? 24)), 15, 45),
    quality,
    starter: Boolean(patch.starter),
    potentialStars: clamp(Math.round(Number(patch.potentialStars || 0)), 0, 5),
    developmentYears: Math.max(0, Math.round(Number(patch.developmentYears || 0))),
    fitness: clamp(Math.round(Number(patch.fitness ?? 100)), 1, 100),
    morale: clamp(Math.round(Number(patch.morale ?? team.morale ?? 70)), 1, 100),
    salary: Math.max(0, Math.round(Number(patch.salary ?? Math.max(8, quality * 0.42)))),
    gamesInRow: Number(patch.gamesInRow || 0),
    yellowCards: Number(patch.yellowCards || 0),
    suspendedRounds: Number(patch.suspendedRounds || 0),
    injuredRounds: Number(patch.injuredRounds || 0),
    traits: normalizePlayerTraits(patch.traits, position, index),
    market: normalizeEditableMarket(patch.market)
  };
  return ensurePlayerMetadata(team, player, index, averageSquadQualityServer(team));
}

function normalizeEditablePosition(value) {
  const position = String(value || "").toUpperCase();
  return ["GOL", "ZAG", "LD", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA"].includes(position) ? position : "MC";
}

function normalizeEditableMarket(value = {}) {
  const market = value && typeof value === "object" ? value : {};
  return {
    listed: Boolean(market.listed),
    star: Boolean(market.star),
    topWorld: Boolean(market.topWorld),
    loan: Boolean(market.loan)
  };
}

function sanitizeHexColor(value, fallback) {
  const color = String(value || "").trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
}
