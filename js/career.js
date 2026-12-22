// SPRINT v15 — full-screen Season / Stage Select with D→S class requirements + class-only events
// v15: 3 categories × 20 stages (60 stages, D→S ladder + A→B sprints) + 5 CLASS-ONLY events.
import * as garage from './garage.js?v=26';
import * as admin from './admin.js?v=26';
import { TRACK_DEFS, buildTrack } from './tracks.js?v=26';

export const CATS = ['drift', 'street', 'f1'];
export const CAT_INFO = {
  drift: { label: 'RALLY', ko: '랠리', color: '#ff8a1e', mode: 'drift' },
  street: { label: 'STREET', ko: '스트리트', color: '#2ad8ff', mode: 'street' },
  f1: { label: 'F1', ko: 'F1 그랑프리', color: '#ff3a4c', mode: 'f1' },
};
export const RULES = {
  classic: { id: 'classic', label: 'CLASSIC', ko: '클래식 레이스', desc: '완주 ★1 · 2위 ★2 · 1위 ★3' },
  time: { id: 'time', label: 'TIME', ko: '타임 어택', desc: '컷 타임 안 완주 (★1/★2/★3)' },
  elimination: { id: 'elimination', label: '🔥 최후의 승자', ko: '최후의 승자', desc: '일정 시간마다 최하위 1대 탈락 · 최후의 1위 생존!' },
  infection: { id: 'infection', label: '☣ 감염 모드', ko: '감염 모드', desc: '출발 10초 후 최하위 차량 감염 · 독성 네온·무한 니트로·접촉 감염·카운트다운!' },
  sprint: { id: 'sprint', label: 'SPRINT', ko: 'A→B 스프린트', desc: '점대점 원샷 질주 · 0% → 100% (랩 반복 없음!)' },
};

const R_D = { cr: 4000, gem: 4, perStarCr: 800, perStarGem: 1 };
const R_C = { cr: 9000, gem: 6, perStarCr: 1500, perStarGem: 1 };
const R_B = { cr: 22000, gem: 10, perStarCr: 3500, perStarGem: 2 };
const R_A = { cr: 55000, gem: 16, perStarCr: 8000, perStarGem: 3 };
const R_S = { cr: 120000, gem: 25, perStarCr: 18000, perStarGem: 4 };

export const STAGES = [
  // ---------------- DRIFT (12 stages) ----------------
  { id: 'drift-1', cat: 'drift', idx: 1, cls: 'D', name: 'FIRST NIGHT', map: 'touge', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.84, reward: R_D, pr: 330, blurb: '야간 고갯길 첫 스프린트' },
  { id: 'drift-2', cat: 'drift', idx: 2, cls: 'D', name: 'HARBOR CONTAGION', map: 'harbor', rule: 'infection', laps: 2, aiCount: 7, aiSkill: 0.88, reward: R_D, pr: 345, blurb: '출발 10초 후 최하위 감염 · 접촉 전염 · 독성 네온 질주' },
  { id: 'drift-3', cat: 'drift', idx: 3, cls: 'C', name: 'CANYON CLOCK', map: 'canyon', rule: 'time', laps: 2, cutSpeeds: [24, 28, 32], aiCount: 0, reward: R_C, pr: 420, blurb: '석양 협곡 컷 타임 안에 완주' },
  { id: 'drift-4', cat: 'drift', idx: 4, cls: 'C', name: 'RAIN ROYALE', map: 'rain', rule: 'elimination', koInterval: 20, aiCount: 7, aiSkill: 0.9, reward: R_C, pr: 445, blurb: '20초마다 최하위 탈락 — 최후 1위 생존!' },
  { id: 'drift-5', cat: 'drift', idx: 5, cls: 'B', name: 'NEON DUEL', map: 'harbor', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 0.97, reward: R_B, pr: 505, blurb: '네온 항만 3랩 정면 승부' },
  { id: 'drift-6', cat: 'drift', idx: 6, cls: 'B', name: 'MIDNIGHT OUTBREAK', map: 'touge', rule: 'infection', laps: 2, aiCount: 7, aiSkill: 0.95, reward: R_B, pr: 535, blurb: '야간 고갯길 감염 서바이벌 · 출발 10초 후 최하위 감염!' },
  { id: 'drift-7', cat: 'drift', idx: 7, cls: 'A', name: 'CANYON KING', map: 'canyon', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 595, blurb: '요동치는 협곡 능선 3랩 왕좌전' },
  { id: 'drift-8', cat: 'drift', idx: 8, cls: 'A', name: 'SKYLINE SPRINT', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.98, reward: R_A, pr: 610, blurb: '고가도로 스카이라인 A→B 원샷 질주!' },
  { id: 'drift-9', cat: 'drift', idx: 9, cls: 'S', name: 'CITY LIGHTS', map: 'rain', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.02, reward: R_S, pr: 665, blurb: '야간 도심 3랩 하이퍼 드리프트' },
  { id: 'drift-10', cat: 'drift', idx: 10, cls: 'S', name: 'DOCK LAST STAND', map: 'harbor', rule: 'elimination', koInterval: 18, aiCount: 7, aiSkill: 1.03, reward: R_S, pr: 680, blurb: '18초마다 1대 탈락 — 항만 생존전' },
  { id: 'drift-11', cat: 'drift', idx: 11, cls: 'S', name: 'GREEN HELL', map: 'nord', rule: 'classic', laps: 1, aiCount: 7, aiSkill: 0.98, reward: R_S, pr: 700, blurb: '뉘르부르크링 노르드슐라이페 20.7km 1랩!' },
  { id: 'drift-12', cat: 'drift', idx: 12, cls: 'S', name: 'EXPRESS FINAL', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.05, reward: R_S, pr: 720, blurb: '스카이라인 익스프레스 최종 결승 스프린트' },

  // ---------------- STREET (12 stages) ----------------
  { id: 'street-1', cat: 'street', idx: 1, cls: 'D', name: 'WET START', map: 'rain', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.85, reward: R_D, pr: 330, blurb: '비 오는 도심 첫 레이스' },
  { id: 'street-2', cat: 'street', idx: 2, cls: 'D', name: 'DUSK SPRINT', map: 'canyon', rule: 'time', laps: 2, cutSpeeds: [26, 30, 34], aiCount: 0, reward: R_D, pr: 350, blurb: '석양 협곡 타임 어택' },
  { id: 'street-3', cat: 'street', idx: 3, cls: 'C', name: 'NEON INFECTION', map: 'harbor', rule: 'infection', laps: 2, aiCount: 7, aiSkill: 0.9, reward: R_C, pr: 425, blurb: '네온 항만 감염 모드 · 최하위 감염 · 접촉 전염!' },
  { id: 'street-4', cat: 'street', idx: 4, cls: 'C', name: 'PASS IN THE RAIN', map: 'touge', rule: 'elimination', koInterval: 20, aiCount: 7, aiSkill: 0.92, reward: R_C, pr: 450, blurb: '산악 도로 녹아웃 서바이벌' },
  { id: 'street-5', cat: 'street', idx: 5, cls: 'B', name: 'HARBOR CLOCK', map: 'harbor', rule: 'time', laps: 2, cutSpeeds: [27, 31, 35], aiCount: 0, reward: R_B, pr: 510, blurb: '항만 컷 타임 챌린지' },
  { id: 'street-6', cat: 'street', idx: 6, cls: 'B', name: 'CANYON RUN', map: 'canyon', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 0.96, reward: R_B, pr: 525, blurb: '능선을 넘는 협곡 3랩 배틀' },
  { id: 'street-7', cat: 'street', idx: 7, cls: 'A', name: 'DOWNTOWN KING', map: 'rain', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 600, blurb: '빗길 도심 3랩 왕좌전' },
  { id: 'street-8', cat: 'street', idx: 8, cls: 'A', name: 'OVERPASS SPRINT', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.98, reward: R_A, pr: 615, blurb: '고가 고속도로 A→B 스프린트!' },
  { id: 'street-9', cat: 'street', idx: 9, cls: 'S', name: 'MIDNIGHT MONACO', map: 'monaco', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.02, reward: R_S, pr: 668, blurb: '해안 시가지 3랩 하이퍼 배틀' },
  { id: 'street-10', cat: 'street', idx: 10, cls: 'S', name: 'HARBOUR CLOCK', map: 'monaco', rule: 'time', laps: 2, cutSpeeds: [30, 34, 38], aiCount: 0, reward: R_S, pr: 688, blurb: '모나코 타임 어택' },
  { id: 'street-11', cat: 'street', idx: 11, cls: 'S', name: 'NORDSCHLEIFE 1 LAP', map: 'nord', rule: 'classic', laps: 1, aiCount: 7, aiSkill: 1.0, reward: R_S, pr: 710, blurb: '그린 헬 20.7km · 290m 고저차 1랩' },
  { id: 'street-12', cat: 'street', idx: 12, cls: 'S', name: 'EXPRESS FINAL', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.04, reward: R_S, pr: 730, blurb: '스카이라인 익스프레스 최종 스프린트' },

  // ---------------- F1 (12 stages) ----------------
  { id: 'f1-1', cat: 'f1', idx: 1, cls: 'D', name: 'ROOKIE LIGHTS', map: 'apexgp', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.86, reward: R_D, pr: 335, blurb: '그랑프리 데뷔전 · 2랩' },
  { id: 'f1-2', cat: 'f1', idx: 2, cls: 'D', name: 'HARBOUR LAP', map: 'monaco', rule: 'time', laps: 2, cutSpeeds: [24, 28, 32], aiCount: 0, reward: R_D, pr: 355, blurb: '타이트 항만 시가지 컷 타임' },
  { id: 'f1-3', cat: 'f1', idx: 3, cls: 'B', name: 'DRS HUNT', map: 'apexgp', rule: 'elimination', koInterval: 22, aiCount: 7, aiSkill: 0.92, reward: R_B, pr: 510, blurb: '22초마다 1대 탈락 — 서바이벌 GP' },
  { id: 'f1-4', cat: 'f1', idx: 4, cls: 'B', name: 'BARRIER RUN', map: 'monaco', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 0.95, reward: R_B, pr: 535, blurb: '배리어 바로 옆 고속 코너링 3랩' },
  { id: 'f1-5', cat: 'f1', idx: 5, cls: 'A', name: 'TIME TRIAL GP', map: 'apexgp', rule: 'time', laps: 2, cutSpeeds: [34, 40, 46], aiCount: 0, reward: R_A, pr: 600, blurb: '그랑프리 서킷 타임 어택' },
  { id: 'f1-6', cat: 'f1', idx: 6, cls: 'A', name: 'CITY SPRINT GP', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.96, reward: R_A, pr: 618, blurb: '고가도로 위 오픈휠 A→B 스프린트' },
  { id: 'f1-7', cat: 'f1', idx: 7, cls: 'A', name: 'PRINCIPALITY', map: 'monaco', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 635, blurb: '모나코 3랩 정면 승부' },
  { id: 'f1-8', cat: 'f1', idx: 8, cls: 'S', name: 'APEX FINAL', map: 'apexgp', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.02, reward: R_S, pr: 670, blurb: '그랑프리 서킷 3랩 결승' },
  { id: 'f1-9', cat: 'f1', idx: 9, cls: 'S', name: 'GRAND FINAL', map: 'monaco', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.03, reward: R_S, pr: 690, blurb: '항만 3랩 최종 결승' },
  { id: 'f1-10', cat: 'f1', idx: 10, cls: 'S', name: 'NORDSCHLEIFE TIME', map: 'nord', rule: 'time', laps: 1, cutSpeeds: [42, 47, 52], aiCount: 0, reward: R_S, pr: 705, blurb: '그린 헬 1랩 타임 어택 (컷 타임 ★1/★2/★3)' },
  { id: 'f1-11', cat: 'f1', idx: 11, cls: 'S', name: 'NORDSCHLEIFE GP', map: 'nord', rule: 'classic', laps: 1, aiCount: 7, aiSkill: 0.98, reward: R_S, pr: 715, blurb: '그린 헬 20.7km 라이벌 3대와 1랩 승부' },
  { id: 'f1-12', cat: 'f1', idx: 12, cls: 'S', name: 'EXPRESS SPRINT', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.05, reward: R_S, pr: 740, blurb: '스카이라인 익스프레스 최종 스프린트' },
  // ================= v15 MASSIVE SEASON EXPANSION — 8 extra stages per category (idx 13–20) =================
  // RALLY (drift)
  { id: 'drift-13', cat: 'drift', idx: 13, cls: 'D', name: 'TRAIL BLAZE', map: 'touge', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.86, reward: R_D, pr: 345, blurb: '고갯길 입문 A→B 스프린트' },
  { id: 'drift-14', cat: 'drift', idx: 14, cls: 'C', name: 'RAIN FOREST RALLY', map: 'rain', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 0.9, reward: R_C, pr: 440, blurb: '빗길 도심 3랩 랠리 크로스' },
  { id: 'drift-15', cat: 'drift', idx: 15, cls: 'C', name: 'HARBOR SPRINT', map: 'harbor', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.92, reward: R_C, pr: 455, blurb: '항만 컨테이너 A→B 스프린트' },
  { id: 'drift-16', cat: 'drift', idx: 16, cls: 'B', name: 'CANYON CONTAGION', map: 'canyon', rule: 'infection', laps: 2, aiCount: 7, aiSkill: 0.96, reward: R_B, pr: 530, blurb: '협곡 능선 감염 모드 · 독성 네온 질주' },
  { id: 'drift-17', cat: 'drift', idx: 17, cls: 'B', name: 'DOCK KNOCKOUT', map: 'harbor', rule: 'elimination', koInterval: 20, aiCount: 7, aiSkill: 0.97, reward: R_B, pr: 548, blurb: '20초마다 최하위 탈락 항만 서바이벌' },
  { id: 'drift-18', cat: 'drift', idx: 18, cls: 'A', name: 'AURORA SPRINT', map: 'canyon', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 615, blurb: '석양 협곡 A→B 스프린트' },
  { id: 'drift-19', cat: 'drift', idx: 19, cls: 'A', name: 'MIDNIGHT YOKOHAMA', map: 'rain', rule: 'time', laps: 2, cutSpeeds: [29, 33, 37], aiCount: 0, reward: R_A, pr: 628, blurb: '야간 도심 랠리 타임 어택' },
  { id: 'drift-20', cat: 'drift', idx: 20, cls: 'A', name: 'ALPINE SPRINT', map: 'touge', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.02, reward: R_A, pr: 640, blurb: '고갯길 A→B 스프린트 타임 배틀' },
  { id: 'drift-21', cat: 'drift', idx: 21, cls: 'S', name: 'GREEN HELL OUTBREAK', map: 'nord', rule: 'infection', laps: 1, aiCount: 7, aiSkill: 0.98, reward: R_S, pr: 705, blurb: '그린 헬 20.7km 감염 서바이벌' },
  { id: 'drift-22', cat: 'drift', idx: 22, cls: 'S', name: 'SKYLINE SIEGE', map: 'touge', rule: 'elimination', koInterval: 18, aiCount: 7, aiSkill: 1.04, reward: R_S, pr: 725, blurb: '고가도로 3랩 최후의 생존자전' },
  { id: 'drift-23', cat: 'drift', idx: 23, cls: 'S', name: 'MONACO RALLY TIME', map: 'monaco', rule: 'time', laps: 2, cutSpeeds: [31, 35, 39], aiCount: 0, reward: R_S, pr: 735, blurb: '해안 시가지 타임 어택' },
  { id: 'drift-24', cat: 'drift', idx: 24, cls: 'S', name: 'WORLD RALLY FINAL', map: 'nord', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.06, reward: R_S, pr: 748, blurb: '그린 헬 최종 챔피언십 스프린트' },
  // v19 — NEW A→B COAST SPRINT STAGES (drone maps)
  { id: 'street-25', cat: 'street', idx: 25, cls: 'B', name: 'COAST TUNNEL SPRINT', map: 'coast', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.95, reward: R_B, pr: 520, blurb: '해안 터널 → 오션 비스타 A→B 스프린트' },
  { id: 'street-26', cat: 'street', idx: 26, cls: 'A', name: 'COAST ROCKS SPRINT', map: 'coast_rocks', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 612, blurb: '절벽 해안도로 S-벤드 A→B 스프린트' },
  { id: 'drift-25', cat: 'drift', idx: 25, cls: 'B', name: 'COAST TUNNEL RALLY', map: 'coast', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.94, reward: R_B, pr: 524, blurb: '해안 터널 랠리 A→B 스프린트' },
  { id: 'drift-26', cat: 'drift', idx: 26, cls: 'A', name: 'COAST ROCKS RALLY', map: 'coast_rocks', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.01, reward: R_A, pr: 616, blurb: '해안 절벽 랠리 A→B 스프린트' },
  { id: 'f1-25', cat: 'f1', idx: 25, cls: 'A', name: 'COAST VISTA SPRINT', map: 'coast_rocks', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 618, blurb: '해안 오픈휠 A→B 스프린트' },
  // v21 — REAL-GLB ROAD MAPS (cars drive directly on the scanned asphalt of the downloaded CC BY 4.0 scans)
  { id: 'street-27', cat: 'street', idx: 27, cls: 'B', name: 'TOUGE PASS SPRINT', map: 'touge_pass', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.97, reward: R_B, pr: 540, blurb: '실사 스캔 고갯길 그대로 · 헤어핀 3개 · 790m A→B 스프린트' },
  { id: 'drift-27', cat: 'drift', idx: 27, cls: 'B', name: 'TOUGE PASS RALLY', map: 'touge_pass', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.95, reward: R_B, pr: 536, blurb: '실사 스캔 고갯길 다운힐 랠리 스프린트' },
  // v23 — REAL-GLB GAME TRACKS (downloaded hand-modeled circuit / mountain GLBs: desert, racetrack, city, cherry)
  { id: 'street-28', cat: 'street', idx: 28, cls: 'A', name: 'DESERT CIRCUIT GP', map: 'desert', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.99, reward: R_A, pr: 618, blurb: '모델링 그대로 달리는 사막 서킷 946m 2랩' },
  { id: 'street-29', cat: 'street', idx: 29, cls: 'S', name: 'CITY OVERPASS', map: 'city', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 1.02, reward: R_S, pr: 690, blurb: '실제 GLB 도심 도로망 1.89km 2랩 · 고가램프 질주' },
  { id: 'drift-28', cat: 'drift', idx: 28, cls: 'A', name: 'CHERRY MOUNTAIN', map: 'cherry', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 620, blurb: '벚꽃 산악 도로 1.99km A→B 업힐 스프린트' },
  { id: 'drift-29', cat: 'drift', idx: 29, cls: 'S', name: 'DESERT RALLY', map: 'desert', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 1.02, reward: R_S, pr: 688, blurb: '사막 서킷 2랩 랠리 배틀 · 선인장·협곡 사이 드리프트' },
  { id: 'drift-30', cat: 'drift', idx: 30, cls: 'S', name: 'RACEWAY RALLY FINAL', map: 'racetrack', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 1.04, reward: R_S, pr: 700, blurb: '그랑프리 레이스웨이 922m 2랩 랠리 최종전' },
  { id: 'f1-26', cat: 'f1', idx: 26, cls: 'A', name: 'GRAND PRIX RACEWAY', map: 'racetrack', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 640, blurb: '실제 모델링 그랑프리 서킷 922m 3랩 승부' },
  { id: 'f1-27', cat: 'f1', idx: 27, cls: 'S', name: 'CITY OVERPASS GP', map: 'city', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 1.03, reward: R_S, pr: 700, blurb: '도심 고가도로 1.89km 2랩 오픈휠 그랑프리' },
  { id: 'f1-28', cat: 'f1', idx: 28, cls: 'S', name: 'DESERT GRAND FINAL', map: 'desert', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.05, reward: R_S, pr: 712, blurb: '사막 서킷 3랩 그랑프리 최종 결승' },
  // STREET
  { id: 'street-13', cat: 'street', idx: 13, cls: 'D', name: 'CITY LIGHTS DUSK', map: 'monaco', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.86, reward: R_D, pr: 345, blurb: '해안 시가지 입문 스트리트' },
  { id: 'street-14', cat: 'street', idx: 14, cls: 'C', name: 'HARBOR SPRINT C', map: 'harbor', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.9, reward: R_C, pr: 440, blurb: '항만 A→B 스프린트' },
  { id: 'street-15', cat: 'street', idx: 15, cls: 'C', name: 'TOUGE KNOCKOUT', map: 'touge', rule: 'elimination', koInterval: 20, aiCount: 7, aiSkill: 0.93, reward: R_C, pr: 452, blurb: '산악 도로 서바이벌' },
  { id: 'street-16', cat: 'street', idx: 16, cls: 'B', name: 'EXPRESS OUTBREAK', map: 'rain', rule: 'infection', laps: 2, aiCount: 7, aiSkill: 0.96, reward: R_B, pr: 535, blurb: '고가도로 감염 모드' },
  { id: 'street-17', cat: 'street', idx: 17, cls: 'B', name: 'RAINY NIGHT SPRINT', map: 'rain', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.97, reward: R_B, pr: 550, blurb: '빗길 도심 A→B 스프린트' },
  { id: 'street-18', cat: 'street', idx: 18, cls: 'A', name: 'CANYON TIME ATTACK', map: 'canyon', rule: 'time', laps: 2, cutSpeeds: [30, 34, 38], aiCount: 0, reward: R_A, pr: 610, blurb: '협곡 타임 어택' },
  { id: 'street-19', cat: 'street', idx: 19, cls: 'A', name: 'PRINCIPALITY SPRINT', map: 'monaco', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.01, reward: R_A, pr: 628, blurb: '모나코 해안 A→B 스프린트' },
  { id: 'street-20', cat: 'street', idx: 20, cls: 'A', name: 'NEON RUSH', map: 'rain', rule: 'elimination', koInterval: 18, aiCount: 7, aiSkill: 1.03, reward: R_A, pr: 642, blurb: '야간 도심 최후의 생존자전' },
  { id: 'street-21', cat: 'street', idx: 21, cls: 'S', name: 'GREEN HELL SPRINT', map: 'nord', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.0, reward: R_S, pr: 710, blurb: '그린 헬 20.7km A→B 스프린트' },
  { id: 'street-22', cat: 'street', idx: 22, cls: 'S', name: 'METRO LAST STAND', map: 'metro', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.04, reward: R_S, pr: 725, blurb: '고가도로 3랩 하이퍼 배틀' },
  { id: 'street-23', cat: 'street', idx: 23, cls: 'S', name: 'MONACO CONTAGION', map: 'monaco', rule: 'infection', laps: 2, aiCount: 7, aiSkill: 1.03, reward: R_S, pr: 736, blurb: '해안 시가지 감염 모드' },
  { id: 'street-24', cat: 'street', idx: 24, cls: 'S', name: 'STREET KING FINAL', map: 'apexgp', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.06, reward: R_S, pr: 750, blurb: '스트리트 킹 최종 결승' },
  // F1
  { id: 'f1-13', cat: 'f1', idx: 13, cls: 'D', name: 'CITY DEBUT', map: 'monaco', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.86, reward: R_D, pr: 345, blurb: '모나코 시가지 데뷔전' },
  { id: 'f1-14', cat: 'f1', idx: 14, cls: 'C', name: 'DRS SPRINT', map: 'apexgp', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.9, reward: R_C, pr: 445, blurb: '그랑프리 서킷 A→B 스프린트' },
  { id: 'f1-15', cat: 'f1', idx: 15, cls: 'C', name: 'SKYLINE GP SPRINT', map: 'metro', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 0.92, reward: R_C, pr: 458, blurb: '고가도로 오픈휠 스프린트' },
  { id: 'f1-16', cat: 'f1', idx: 16, cls: 'B', name: 'HARBOUR KNOCKOUT', map: 'monaco', rule: 'elimination', koInterval: 20, aiCount: 7, aiSkill: 0.95, reward: R_B, pr: 532, blurb: '20초마다 1대 탈락 모나코 서바이벌' },
  { id: 'f1-17', cat: 'f1', idx: 17, cls: 'B', name: 'RAIN MASTER GP', map: 'rain', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 0.97, reward: R_B, pr: 550, blurb: '빗길 시가지 3랩 그랑프리' },
  { id: 'f1-18', cat: 'f1', idx: 18, cls: 'A', name: 'PODIUM SPRINT', map: 'apexgp', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 612, blurb: '그랑프리 서킷 A→B 스프린트' },
  { id: 'f1-19', cat: 'f1', idx: 19, cls: 'A', name: 'INFECTION GP', map: 'monaco', rule: 'infection', laps: 2, aiCount: 7, aiSkill: 1.0, reward: R_A, pr: 630, blurb: '모나코 감염 모드 그랑프리' },
  { id: 'f1-20', cat: 'f1', idx: 20, cls: 'A', name: 'EXPRESS ELIMINATION', map: 'monaco', rule: 'elimination', koInterval: 18, aiCount: 7, aiSkill: 1.02, reward: R_A, pr: 645, blurb: '고가도로 최후의 생존자전' },
  { id: 'f1-21', cat: 'f1', idx: 21, cls: 'S', name: 'NORDSCHLEIFE SPRINT', map: 'nord', rule: 'sprint', laps: 1, aiCount: 7, aiSkill: 1.0, reward: R_S, pr: 712, blurb: '그린 헬 20.7km A→B 스프린트' },
  { id: 'f1-22', cat: 'f1', idx: 22, cls: 'S', name: 'GRAND PRIX CONTAGION', map: 'apexgp', rule: 'infection', laps: 2, aiCount: 7, aiSkill: 1.03, reward: R_S, pr: 728, blurb: '그랑프리 서킷 감염 모드' },
  { id: 'f1-23', cat: 'f1', idx: 23, cls: 'S', name: 'PRINCIPALITY TIME', map: 'monaco', rule: 'time', laps: 2, cutSpeeds: [33, 37, 41], aiCount: 0, reward: R_S, pr: 738, blurb: '모나코 타임 어택' },
  { id: 'f1-24', cat: 'f1', idx: 24, cls: 'S', name: 'WORLD CHAMPION FINAL', map: 'apexgp', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.06, reward: R_S, pr: 752, blurb: '월드 챔피언 최종 결승' },
];

// v10 CLASS-ONLY events — only a car of the exact class can enter; uses the best owned car of that class
export const CLASS_EVENTS = [
  { id: 'class-D', cls: 'D', name: 'CLASS D 전용 · ROOKIE CUP', cat: 'street', map: 'rain', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.86, reward: R_D },
  { id: 'class-C', cls: 'C', name: 'CLASS C 전용 · SPORT CUP', cat: 'drift', map: 'harbor', rule: 'classic', laps: 2, aiCount: 7, aiSkill: 0.9, reward: R_C },
  { id: 'class-B', cls: 'B', name: 'CLASS B 전용 · PERFORMANCE CUP', cat: 'street', map: 'canyon', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 0.95, reward: R_B },
  { id: 'class-A', cls: 'A', name: 'CLASS A 전용 · SUPER CUP', cat: 'street', map: 'rain', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.0, reward: R_A },
  { id: 'class-S', cls: 'S', name: 'CLASS S 전용 · APEX CROWN', cat: 'f1', map: 'apexgp', rule: 'classic', laps: 3, aiCount: 7, aiSkill: 1.04, reward: R_S },
];
export const EVENT_BY_ID = Object.fromEntries(CLASS_EVENTS.map((e) => [e.id, e]));

export const STAGE_BY_ID = Object.fromEntries(STAGES.map((s) => [s.id, s]));
export function stagesOf(cat) { return STAGES.filter((s) => s.cat === cat).sort((a, b) => a.idx - b.idx); }
export function getStage(cat, idx) { return STAGES.find((s) => s.cat === cat && s.idx === Number(idx)) || null; }
export function mapName(mapId) { return (TRACK_DEFS[mapId] && TRACK_DEFS[mapId].name) || String(mapId).toUpperCase(); }
export function mapPreview(mapId) { return `assets/maps/${mapId}.jpg`; }

// cached track lengths for ★ cut-time display
const lenCache = {};
export function mapLength(mapId) {
  if (!lenCache[mapId]) {
    try { lenCache[mapId] = buildTrack(TRACK_DEFS[mapId]).L; } catch (e) { lenCache[mapId] = 1200; }
  }
  return lenCache[mapId];
}
export function stageCuts(stage) {
  if (!stage || stage.rule !== 'time' || !stage.cutSpeeds) return null;
  const base = (stage.laps || 2) * mapLength(stage.map);
  return stage.cutSpeeds.map((v) => base / v);
}
export function stageTargets(stage) { return stage && stage.targets ? stage.targets : null; }

export function isUnlocked(cat, idx) {
  try { if (admin.isAdmin && admin.isAdmin()) return true; } catch (e) {}   // admin (singmingee) tests every map instantly
  if (Number(idx) <= 1) return true;
  return garage.getStageStars(`${cat}-${Number(idx) - 1}`) >= 1;
}
export function stageStars(id) { return garage.getStageStars(id); }
export function categoryStars(cat) { return stagesOf(cat).reduce((a, s) => a + garage.getStageStars(s.id), 0); }
export function totalStars() { return STAGES.reduce((a, s) => a + garage.getStageStars(s.id), 0); }

// v11 pre-race select: every owned car eligible for this stage — same class + category first,
// then any owned car of the required class (so DRIFT/F1 seasons stay playable while the roster fills out), best-PR first
export function eligibleCarsForStage(stage) {
  if (!stage) return [];
  if (stage.ruleId === 'free') { const eq = garage.getEquippedDef(stage.cat); return eq && garage.isOwned(eq.id) ? [eq] : []; }
  // v13 STRICT: only cars of the SAME mode (DRIFT / STREET / F1) AND required class can enter — no cross-mode fallback
  const list = garage.CARS.filter((c) => c.cat === stage.cat && c.cls === stage.cls && garage.isOwned(c.id));
  list.sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
  if (list.length) return list;
  // v14.5 ADMIN BYPASS: singmingee can test ANY stage/class instantly (unowned class car is provided as a loaner)
  try {
    if (admin.isAdmin && admin.isAdmin()) {
      const loan = garage.CARS.filter((c) => c.cat === stage.cat && c.cls === stage.cls);
      loan.sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
      if (loan.length) return loan;
      const anyCat = garage.CARS.filter((c) => c.cat === stage.cat);
      anyCat.sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
      return anyCat;
    }
  } catch (e) {}
  return [];
}
// The car used for a stage: best owned car of the required class (same category preferred).
export function carForStage(stage) {
  if (!stage) return null;
  if (stage.ruleId === 'free') { return garage.getEquippedDef(stage.cat); }
  const list = eligibleCarsForStage(stage);
  return list[0] || null;
}
export function stageLockReason(stage) {
  if (!stage) return '스테이지를 찾을 수 없습니다';
  try { if (admin.isAdmin && admin.isAdmin()) return null; } catch (e) {}
  if (!isUnlocked(stage.cat, stage.idx || 1)) return '이전 스테이지를 ★1 이상으로 클리어하면 해금';
  const car = carForStage(stage);
  if (!car) { const ci = CAT_INFO[stage.cat] || { label: stage.cat }; return `${ci.label} 모드 · CLASS ${stage.cls} 차량을 보유해야 참가할 수 있습니다`; }
  return null;
}
export function classEventLockReason(ev) {
  const car = carForClassEvent(ev);
  if (!car) { const ci = CAT_INFO[ev.cat] || { label: ev.cat }; return `${ci.label} 모드 · CLASS ${ev.cls} 차량 미보유 — 상점에서 구매하세요`; }
  return null;
}
export function carForClassEvent(ev) {
  // strict: same mode + class, best PR owned
  const list = garage.CARS.filter((c) => c.cat === ev.cat && c.cls === ev.cls && garage.isOwned(c.id));
  list.sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
  if (list.length) return list[0] || null;
  try {
    if (admin.isAdmin && admin.isAdmin()) {
      const loan = garage.CARS.filter((c) => c.cat === ev.cat && c.cls === ev.cls);
      loan.sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
      return loan[0] || null;
    }
  } catch (e) {}
  return null;
}

// ---------------------------------------------------------------------------
// Result evaluation
// ---------------------------------------------------------------------------
export function evaluateStars(stage, race, res) {
  const rule = stage.rule;
  if (rule === 'sprint') {
    const rank = res.rank || 1;
    const stars = rank === 1 ? 3 : rank <= 2 ? 2 : 1;
    return { stars, detail: `A→B 스프린트 ${rank}위 완주` };
  }
  if (rule === 'classic' || rule === 'infection') {
    const rank = res.rank || 1;
    const stars = rank === 1 ? 3 : rank <= 2 ? 2 : 1;
    return { stars, detail: rule === 'infection' ? `감염 모드 ${rank}위 완주` : `${rank}위 완주` };
  }
  if (rule === 'time') {
    const cuts = res.cuts || stageCuts(stage) || [999, 999, 999];
    if (res.timeUp) return { stars: 0, detail: '시간 초과' };
    const total = res.total || 0;
    const stars = total <= cuts[2] ? 3 : total <= cuts[1] ? 2 : total <= cuts[0] ? 1 : 0;
    return { stars, detail: `${total.toFixed(3)}s` };
  }
  if (rule === 'knockout' || rule === 'elimination') {
    const ko = res.knockout || race.koResult || {};
    if (ko.won) return { stars: 3, detail: '최후의 1위 생존!' };
    const survived = Number(ko.survived) || 0;
    const stars = survived >= 2 ? 2 : survived >= 1 ? 1 : 0;
    return { stars, detail: `${ko.place || 4}위 탈락` };
  }
  return { stars: 0, detail: '' };
}

export function grantStage(stage, stars) {
  const rec = garage.recordStageStars(stage.id, stars);
  const improved = rec.improved;
  let cr = 0, gem = 0;
  const lines = [];
  const fresh = rec.prev === 0;
  const clearedNow = rec.best >= 1;
  if (fresh) {
    // FIRST CLEAR: full 100% CR + GEM stage reward (+ new-star bonus)
    if (improved) {
      const delta = rec.best - rec.prev;
      cr += stage.reward.cr; gem += stage.reward.gem;
      lines.push({ label: `🎉 스테이지 첫 클리어 보상 (100%)`, cr: stage.reward.cr, gem: stage.reward.gem });
      const sc = delta * (stage.reward.perStarCr || 0), sg = delta * (stage.reward.perStarGem || 0);
      if (sc || sg) { cr += sc; gem += sg; lines.push({ label: `★ ${rec.prev} → ★ ${rec.best} (새 별 ${delta}개)`, cr: sc, gem: sg }); }
      if (cr || gem) garage.addCurrency({ cr, gem });
    }
  } else if (clearedNow || stars >= 1) {
    // REPEAT CLEAR of an already-cleared stage: only ~35% CR, NO repeat first-clear GEM bonus
    const repCr = Math.max(0, Math.round((stage.reward.cr || 0) * 0.35));
    const delta = Math.max(0, rec.best - rec.prev);
    const sc = Math.round(delta * (stage.reward.perStarCr || 0) * 0.35);
    cr += repCr + sc;
    lines.push({ label: `🔁 재완주 보상 (35% CR · 첫 클리어 GEM 보너스 없음)`, cr: repCr, gem: 0 });
    if (sc) lines.push({ label: `★ ${rec.prev} → ★ ${rec.best} (별 개선 ${delta}개 · 재완주 35%)`, cr: sc, gem: 0 });
    if (cr) garage.addCurrency({ cr, gem: 0 });
  }
  const next = stage.id === 'free' ? null : getStage(stage.cat, stage.idx + 1);
  const unlockedNext = !!(improved && rec.best >= 1 && next && rec.prev < 1);
  return { prev: rec.prev, best: rec.best, improved, firstClear: fresh && improved, repeat: !fresh, repeatCr: fresh ? 0 : Math.round((stage.reward.cr || 0) * 0.35), cr, gem, lines, unlockedNext, nextStageName: next ? next.name : null };
}

// ---------------------------------------------------------------------------
// UI — full-screen stage select
// ---------------------------------------------------------------------------
let hooks = { onStart: (stage) => {}, onToast: () => {}, onClose: () => {}, onFree: () => {}, onClassEvent: () => {}, onQuickRace: () => {}, onDaily: () => {} };
let ui = { open: false, cat: 'drift', clsFilter: 'ALL', quickMap: 'touge', quickCls: 'D', focus: 'all' };

// v14 — repeatable earning modes (always-open Quick Race + rotating Daily Credit Run / Parts Cup)
export const EARN_MODES = [
  { id: 'quick-race', label: '퀵 레이스 · 파밍 컵', badge: 'ALWAYS OPEN', desc: '어떤 트랙이든 보유 차량으로 반복 주행 — CR + 튜닝 부품 드롭' },
  { id: 'daily-credit', label: '⚡ 데일리 크레딧 런', badge: 'DAILY ×3', desc: '하루 3회 · CR 2배 + 부품 드롭 (한국 시간 자정 초기화)' },
  { id: 'daily-parts', label: '💰 데일리 부품 컵', badge: 'DAILY ×2', desc: '하루 2회 · 엔진·타이어 키트 보장 + 부품 드롭 2배' },
];
export function dailyMapId(kind) {
  const maps = ['touge', 'harbor', 'canyon', 'rain', 'apexgp', 'monaco', 'metro'];
  const d = garage.dailyState().date || '2026-01-01';
  let h = 0; for (let i = 0; i < d.length; i++) h = (h * 31 + d.charCodeAt(i)) % 9973;
  return maps[(h + (kind === 'daily-parts' ? 3 : 0)) % maps.length];
}
export const ALL_MAPS = ['touge', 'harbor', 'canyon', 'rain', 'apexgp', 'monaco', 'metro', 'nord', 'touge_pass', 'desert', 'racetrack', 'city', 'cherry'];
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtT = (t) => {
  if (!isFinite(t)) return '-:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
};
const fmtCR = (n) => garage.formatCR(n);

export function init(h) {
  hooks = { ...hooks, ...(h || {}) };
  const close = $('stageClose'); if (close) close.addEventListener('click', () => closeSeason());
  const tabs = $('stageTabs');
  if (tabs) tabs.addEventListener('click', (e) => {
    const b = e.target.closest('[data-scat]'); if (!b) return;
    ui.cat = b.dataset.scat; renderSeason();
  });
  const list = $('stageList');
  if (list) list.addEventListener('click', (e) => {
    const free = e.target.closest('[data-free-race]');
    if (free) { e.preventDefault(); e.stopPropagation(); hooks.onFree(free.dataset.freeRace); return; }
    const ce = e.target.closest('[data-class-event]');
    if (ce) {
      e.preventDefault(); e.stopPropagation();
      const ev = EVENT_BY_ID[ce.dataset.classEvent]; if (!ev) return;
      const reason = classEventLockReason(ev);
      if (reason) { hooks.onToast(reason); return; }
      const car = carForClassEvent(ev);
      closeSeason();
      hooks.onClassEvent(ev, car);
      return;
    }
    const qm = e.target.closest('[data-quick-map]'); if (qm) { e.preventDefault(); ui.quickMap = qm.dataset.quickMap; renderSeason(); return; }
    const qc = e.target.closest('[data-quick-cls]'); if (qc) { e.preventDefault(); if (!qc.disabled) { ui.quickCls = qc.dataset.quickCls; renderSeason(); } return; }
    const qs = e.target.closest('[data-quick-start]'); if (qs) {
      e.preventDefault(); e.stopPropagation();
      const car = bestOwnedOfClass(ui.quickCls);
      if (!car) { hooks.onToast(`CLASS ${ui.quickCls} 보유 차량이 없어요 · SHOP에서 구매하세요`); return; }
      closeSeason(); hooks.onQuickRace({ mapId: ui.quickMap, cls: ui.quickCls, car }); return;
    }
    const ds = e.target.closest('[data-daily-start]'); if (ds) {
      e.preventDefault(); e.stopPropagation();
      const kind = ds.dataset.dailyStart;
      if (!garage.canRunDaily(kind)) { hooks.onToast(kind === 'daily-credit' ? '오늘 데일리 크레딧 런 3회를 모두 완료했어요 · 내일 다시!' : '오늘 데일리 부품 컵 2회를 모두 완료했어요 · 내일 다시!'); return; }
      closeSeason(); hooks.onDaily(kind, dailyMapId(kind)); return;
    }
    const b = e.target.closest('[data-stage-start]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const stage = STAGE_BY_ID[b.dataset.stageStart];
    if (!stage) return;
    if (!isUnlocked(stage.cat, stage.idx || 1)) { hooks.onToast('이전 스테이지를 ★1 이상으로 클리어하면 해금'); return; }
    closeSeason();
    if (hooks.onPreRace) hooks.onPreRace(stage);
    else { const c0 = carForStage(stage); if (!c0) { hooks.onToast(stageLockReason(stage)); return; } hooks.onStart(stage, c0); }
  });
  const clsBar = $('stageClsFilter');
  if (clsBar) clsBar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-clsf]'); if (!b) return;
    ui.clsFilter = b.dataset.clsf; renderSeason();
  });
}

export function openSeason(cat, clsFilter, focus) {
  if (cat && CATS.includes(cat)) ui.cat = cat;
  if (clsFilter) ui.clsFilter = clsFilter;
  ui.focus = (focus === 'career' || focus === 'quick') ? focus : 'all';
  if (ui.focus === 'quick') ui.clsFilter = 'ALL';
  ui.open = true;
  document.body.classList.add('stage-open');
  const m = $('stageSelect'); if (m) m.classList.remove('hidden');
  renderSeason();
}
export function closeSeason() {
  ui.open = false;
  document.body.classList.remove('stage-open');
  const m = $('stageSelect'); if (m) m.classList.add('hidden');
  hooks.onClose();
}
export function isOpen() { return ui.open; }
export function getUi() { return { ...ui }; }

function bestOwnedOfClass(cls) {
  const list = garage.CARS.filter((c) => c.cls === cls && garage.isOwned(c.id));
  list.sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
  return list[0] || null;
}
function groupByClass(items, getCls, getSort) {
  return garage.CLASS_ORDER.map((cls) => ({
    cls,
    items: items.filter((x) => getCls(x) === cls).sort((a, b) => (getSort ? getSort(a) - getSort(b) : 0)),
  })).filter((g) => g.items.length);
}
function clsGroupHeadHTML(cls, sub) {
  const ci = garage.CLASS_INFO[cls] || { label: 'CLASS ' + cls, ko: '', color: '#9fb0c6' };
  return `<div class="cls-group-head" style="--cc:${ci.color}"><span class="cgh-badge"><em>CLASS</em><b>${cls}</b></span><span class="cgh-line"></span><span class="cgh-sub">${esc(sub || ci.ko || '')}</span></div>`;
}

function objectiveText(stage) {
  const rule = stage.rule;
  if (rule === 'classic') return `${stage.laps || 2}랩 · AI ${stage.aiCount || 7}대 · 8대 그리드 · ★1 완주 / ★2 2위 / ★3 1위`;
  if (rule === 'time') { const c = stageCuts(stage) || []; return `${stage.laps || 2}랩 · 컷 타임 ${c.map(fmtT).join(' / ')}`; }
  if (rule === 'elimination' || rule === 'knockout') return `${stage.koInterval || 20}초마다 최하위 탈락 · 최후의 1위 우승 · ★1 생존 / ★2 결승 / ★3 우승`;
  if (rule === 'infection') return `${stage.laps || 2}랩 · 출발 10초 후 최하위 감염 · 독성 네온 무한 니트로 · 접촉 전염 · 타이머 0 → 폭발 리스폰 · ★1 완주 / ★2 2위 / ★3 1위`;
  if (rule === 'sprint') return `A→B 원샷 스프린트 · ${(mapLength(stage.map) / 1000).toFixed(2)}km · AI ${stage.aiCount || 7}대 · 8대 그리드 · ★1 완주 / ★2 2위 / ★3 1위`;
  return '';
}

function clsBadge(cls) {
  const ci = garage.CLASS_INFO[cls] || { label: 'CLASS ' + cls, color: '#9fb0c6' };
  return `<span class="cls-badge c-${cls}" style="--cc:${ci.color}"><em>CLASS</em><b>${cls}</b></span>`;
}

function stageCardHTML(s) {
  const best = garage.getStageStars(s.id);
  const progLocked = !isUnlocked(s.cat, s.idx);
  const car = carForStage(s);
  // v13 — progression lock blocks the card; a missing mode/class car keeps the card openable so PRE-RACE can show the SHOP CTA
  const reason = progLocked ? '이전 스테이지를 ★1 이상으로 클리어하면 해금' : null;
  const rule = RULES[s.rule] || { label: String(s.rule || 'RACE').toUpperCase() };
  const ci = garage.CLASS_INFO[s.cls] || { label: 'CLASS ' + s.cls, color: '#9fb0c6' };
  const starsHtml = [1, 2, 3].map((n) => `<i class="st-star ${best >= n ? 'on' : ''}">★</i>`).join('');
  const myCar = car ? `${esc(car.name)} · PR ${garage.getStats(car.id).pr}` : null;
  return `<article class="stage-card ${reason ? 'locked' : ''} ${best >= 3 ? 'perfect' : ''} ${s.rule === 'elimination' ? 'rule-elim' : s.rule === 'infection' ? 'rule-infect' : ''}" data-stage="${s.id}" data-cls="${s.cls}">
    <div class="sc-media" style="--map:url('${mapPreview(s.map)}')">
      <img class="sc-thumb" src="${mapPreview(s.map)}" alt="${esc(mapName(s.map))} 프리뷰" loading="lazy" />
      <span class="sc-no">STAGE ${String(s.idx).padStart(2, '0')}</span>
      <span class="sc-rule r-${s.rule}">${rule.label}</span>
      <span class="sc-class" style="--cc:${ci.color}"><em>CLASS</em><b>${s.cls}</b></span>
      <div class="sc-shade"></div>
      <div class="sc-head"><b class="sc-map">${esc(mapName(s.map))}</b><span class="sc-name">${esc(s.name)}</span></div>
    </div>
    <div class="sc-body">
      <p class="sc-rule-desc">📖 ${esc(rule.desc || '')}</p>
      <p class="sc-obj">${esc(objectiveText(s))}<em>${esc(s.blurb)}</em></p>
      <div class="sc-meta">
        <span class="sc-pr">추천 PR <b>${s.pr}</b></span>
        <span class="sc-reward">${best >= 1 ? `첫 클리어 완료 · 🔁 재완주 <b>+${fmtCR(Math.round(s.reward.cr * 0.35))} CR</b> <em>(GEM 없음)</em>` : `첫 클리어 <b>+${fmtCR(s.reward.cr)} CR</b> · <b>+${fmtCR(s.reward.gem)} GEM</b> <em>· 🔁 재완주 ${Math.round(s.reward.cr * 0.35).toLocaleString('en-US')} CR</em>`}</span>
      </div>
      <div class="sc-foot">
        <div class="stc-stars">${starsHtml}</div>
        ${reason
          ? `<span class="sc-lock" title="${esc(reason)}">🔒 ${esc(reason)}</span>`
          : `<span class="sc-mycar">${myCar ? esc(myCar) : `<em class="sc-need">${CAT_INFO[s.cat].label} · CLASS ${s.cls} 차량 미보유</em>`}</span><button class="sc-go ${car ? '' : 'sc-need'}" data-stage-start="${s.id}" type="button">${car ? 'START ▶' : '차량 선택 ▶'}</button>`}
      </div>
    </div>
  </article>`;
}

function freeCardHTML(cat) {
  const info = CAT_INFO[cat];
  const eq = garage.getEquippedDef(cat);
  const mapId = cat === 'drift' ? 'touge' : cat === 'street' ? 'rain' : 'apexgp';
  return `<article class="stage-card free-card" data-stage="free">
    <div class="sc-media" style="--map:url('${mapPreview(mapId)}')">
      <img class="sc-thumb" src="${mapPreview(mapId)}" alt="${esc(mapName(mapId))} 프리뷰" loading="lazy" />
      <span class="sc-no">FREE RACE</span>
      <span class="sc-rule r-free">${info.label}</span>
      <div class="sc-shade"></div>
      <div class="sc-head"><b class="sc-map">${esc(mapName(mapId))}</b><span class="sc-name">자유 주행 · 3랩</span></div>
    </div>
    <div class="sc-body">
      <p class="sc-obj">내 장착 차량으로 바로 달리는 프리 레이스<em>AI 라이벌 7대 · 8대 그리드 · 기록·보상 그대로</em></p>
      <div class="sc-meta"><span class="sc-mycar">${esc(eq ? eq.name : '')} · PR ${eq ? garage.getStats(eq.id).pr : '-'}</span></div>
      <div class="sc-foot"><span class="sc-mycar"></span><button class="sc-go" data-free-race="${cat}" type="button">START ▶</button></div>
    </div>
  </article>`;
}

function classEventCardHTML(ev) {
  const reason = classEventLockReason(ev);
  const car = carForClassEvent(ev);
  const ci = garage.CLASS_INFO[ev.cls] || { color: '#9fb0c6' };
  const mapId = car ? (car.cat === 'drift' ? 'touge' : car.cat === 'street' ? 'rain' : 'apexgp') : ev.map;
  return `<article class="class-event ${reason ? 'locked' : ''}" data-cls="${ev.cls}" style="--cc:${ci.color}">
    <div class="ce-media"><img src="${mapPreview(mapId)}" alt="" loading="lazy" /><span class="ce-badge"><em>CLASS</em><b>${ev.cls}</b></span></div>
    <div class="ce-body">
      <b class="ce-name">${esc(ev.name.split('·')[1] || ev.name)}</b>
      <em class="ce-sub">${esc(ev.name.split('·')[0].trim())} · ${ev.laps}랩 · AI ${ev.aiCount}대 · 8대 그리드</em>
      <div class="ce-row"><span>${car ? esc(car.name) : '보유 차량 없음'}</span><span>+${fmtCR(ev.reward.cr)} CR</span></div>
      ${reason ? `<span class="ce-lock">🔒 ${esc(reason)}</span>` : `<button class="sc-go" data-class-event="${ev.id}" type="button">${ev.cls} 전용 START ▶</button>`}
    </div>
  </article>`;
}

function earnSectionHTML() {
  const d = garage.dailyState();
  const owned = garage.CLASS_ORDER.filter((cls) => garage.CARS.some((c) => c.cls === cls && garage.isOwned(c.id)));
  if (!owned.length) owned.push('D');
  if (!owned.includes(ui.quickCls)) ui.quickCls = owned[0];
  if (!ALL_MAPS.includes(ui.quickMap)) ui.quickMap = 'touge';
  const carsMap = garage.CARS.filter((c) => c.cls === ui.quickCls && garage.isOwned(c.id)).sort((a, b) => garage.getStats(b.id).pr - garage.getStats(a.id).pr);
  const qCar = carsMap[0];
  const mapChips = ALL_MAPS.map((id) => `<button class="ec-chip ${ui.quickMap === id ? 'on' : ''}" data-quick-map="${id}" type="button">${esc(mapName(id))}</button>`).join('');
  const clsChips = garage.CLASS_ORDER.map((cls) => {
    const ci = garage.CLASS_INFO[cls]; const has = owned.includes(cls);
    return `<button class="ec-chip cls ${ui.quickCls === cls ? 'on' : ''} ${has ? '' : 'off'}" data-quick-cls="${cls}" type="button" style="--cc:${ci.color}" ${has ? '' : 'disabled'}>${cls}${has ? '' : ' 🔒'}</button>`;
  }).join('');
  const dailyCard = (kind, mode) => {
    const left = kind === 'daily-credit' ? d.creditLeft : d.partsLeft;
    const max = kind === 'daily-credit' ? d.creditMax : d.partsMax;
    const mapId = dailyMapId(kind);
    return `<article class="earn-card daily ${kind === 'daily-credit' ? 'credit' : 'parts'} ${left <= 0 ? 'done' : ''}">
      <div class="ec-top"><span class="ec-badge">${mode.badge}</span><b>${esc(mode.label)}</b></div>
      <p class="ec-desc">${esc(mode.desc)}<em>오늘 맵 · ${esc(mapName(mapId))} · 남은 횟수 ${left}/${max}</em></p>
      <div class="ec-reward">${kind === 'daily-credit' ? 'CR ×2.0 · 부품 드롭' : '엔진+타이어 키트 보장 · 부품 ×2'}</div>
      <div class="ec-foot">${left > 0 ? `<button class="sc-go ec-go" data-daily-start="${kind}" type="button">${left === max ? 'START ▶' : `${left}회 남음 START ▶`}</button>` : `<span class="ec-lock">오늘 완료 · 내일 다시</span>`}</div>
    </article>`;
  };
  return `<div class="earn-section">
    <div class="class-events-head"><p class="panel-kicker">REPEATABLE EARNING · 반복 파밍 모드</p><h3>퀵 레이스 &amp; 데일리 크레딧·부품 보상</h3></div>
    <div class="earn-grid">
      <article class="earn-card quick">
        <div class="ec-top"><span class="ec-badge">ALWAYS OPEN</span><b>${esc(EARN_MODES[0].label)}</b></div>
        <p class="ec-desc">${esc(EARN_MODES[0].desc)}<em>어떤 트랙이든 · CLASS 선택 가능 · ${qCar ? esc(qCar.name) : '보유 차 없음'}</em></p>
        <div class="ec-chips map-chips">${mapChips}</div>
        <div class="ec-chips cls-chips">${clsChips}</div>
        <div class="ec-foot"><button class="sc-go ec-go" data-quick-start="1" type="button" ${qCar ? '' : 'disabled'}>QUICK RACE START ▶</button></div>
      </article>
      ${dailyCard('daily-credit', EARN_MODES[1])}
      ${dailyCard('daily-parts', EARN_MODES[2])}
    </div>
  </div>`;
}

export function renderSeason() {
  if (!ui.open) return;
  const cat = ui.cat, info = CAT_INFO[cat];
  const focus = ui.focus || 'all';
  const tabsEl = $('stageTabs');
  if (tabsEl) {
    tabsEl.innerHTML = CATS.map((c) => {
      const ci = CAT_INFO[c];
      const st = categoryStars(c);
      return `<button class="st-tab ${c === cat ? 'on' : ''}" data-scat="${c}" type="button" style="--tc:${ci.color}"><b>${ci.label}</b><span>★ ${st}/${stagesOf(c).length * 3}</span></button>`;
    }).join('');
  }
  const title = $('stageTitle');
  if (title) title.textContent = focus === 'quick' ? `${info.ko} · 퀵 & 데일리` : `${info.ko} 시즌`;
  const sub = $('stageSub');
  if (sub) sub.textContent = `SEASON CAREER · ${info.label} · ${stagesOf(cat).length} STAGES · CLASS D → C → B → A → S · 총 ★ ${totalStars()}/${STAGES.length * 3}`;
  const fmtC = garage.formatCRCompact || fmtCR;
  const cr = $('stageCr'); if (cr) cr.textContent = fmtC(garage.getCR());
  const gem = $('stageGem'); if (gem) gem.textContent = fmtC(garage.getGEM());
  const clsBar = $('stageClsFilter');
  if (clsBar) {
    const all = ['ALL', ...garage.CLASS_ORDER];
    clsBar.innerHTML = all.map((k) => {
      const ci = k === 'ALL' ? { label: '전체', color: '#cfd8e6' } : garage.CLASS_INFO[k];
      return `<button class="clsf ${k === 'ALL' ? 'all' : 'cls'} ${ui.clsFilter === k ? 'on' : ''}" data-clsf="${k}" type="button" style="--cc:${ci.color}">${k === 'ALL' ? '<b>ALL</b><span>전체</span>' : `<b>${k}</b><span>CLASS</span>`}</button>`;
    }).join('');
  }
  const list = $('stageList');
  if (!list) return;
  const showCareer = focus !== 'quick';
  const showQuick = focus !== 'career';
  const clsBarEl = $('stageClsFilter'); if (clsBarEl) clsBarEl.style.display = showCareer ? '' : 'none';
  const tabsEl2 = $('stageTabs'); if (tabsEl2) tabsEl2.parentElement && tabsEl2.parentElement.classList.toggle('quick-only', !showCareer);
  const filteredStages = stagesOf(cat).filter((s) => ui.clsFilter === 'ALL' || s.cls === ui.clsFilter);
  const stageGroups = groupByClass(filteredStages, (s) => s.cls, (s) => s.pr || 0);
  const stageHTML = stageGroups.map((g) => `
    ${clsGroupHeadHTML(g.cls, `${g.items.length} STAGES · PR 오름차순`)}
    <div class="stage-grid">${g.items.map(stageCardHTML).join('')}</div>`).join('');
  const evFiltered = CLASS_EVENTS.filter((ev) => ui.clsFilter === 'ALL' || ev.cls === ui.clsFilter);
  const evGroups = groupByClass(evFiltered, (ev) => ev.cls, (ev) => ev.reward.cr);
  const classCards = evGroups.map((g) => `${clsGroupHeadHTML(g.cls, 'CLASS 전용 컵')}<div class="class-event-grid">${g.items.map(classEventCardHTML).join('')}</div>`).join('');
  list.innerHTML = `
    ${(showCareer && ui.clsFilter === 'ALL') ? freeCardHTML(cat) : ''}
    ${showQuick ? earnSectionHTML() : ''}
    ${showCareer ? `<div class="class-events-head"><p class="panel-kicker">SEASON CAREER · CLASS D → S</p><h3>클래스별 스테이지 — D 부터 차근차근</h3></div>
    ${stageHTML}
    ${classCards ? `<div class="class-events-head"><p class="panel-kicker">CLASS-RESTRICTED · 클래스 전용 레이스</p><h3>해당 클래스 차량만 출전할 수 있는 전용 컵</h3></div>${classCards}` : ''}` : ''}
  `;
}
export function getDebug() {
  return { open: ui.open, cat: ui.cat, clsFilter: ui.clsFilter, stars: garage.getCareerStars(), total: totalStars() };
}
