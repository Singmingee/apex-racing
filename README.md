# 🏁 SPRINT — 3모드 3D 웹 아케이드 레이싱

Three.js WebGL 기반의 3모드 3D 아케이드 레이싱 **SPRINT**입니다. 트랙·스카이·사운드는 절차적으로 생성되고, 차량·쇼룸·인트로 시네마틱·해안 드론맵은 실사 `.glb` 에셋으로 구성됩니다.

- **라이브**: https://singmingee.github.io/apex-racing/
- **저장소**: https://github.com/Singmingee/apex-racing

## v20 — 풀 수리 · 복원 · 폴리시 패스

### 회귀 수리 (v19 → v20)
- **모든 차량 바퀴 접지 교정**: 도로 페인트·중앙선·커브(7.5–8.5 cm 돌출)를 아스팔트에 밀착시키고, 카 로드 후 전 차량(플레이어 + AI) 최저점을 `y = 0`에 정확히 스냅. 쇼룸 바닥도 `polygonOffset`으로 타이어가 바닥에 파묻히지 않게 수정.
- **순정 공장 휠 복원**: v19가 일괄 덮어썼던 가짜 OEM 휠 팩(`defaultWheelPack`)을 전면 제거 — `BMW M4`, `KIA STINGER`, `ASTON VANTAGE GT3`, `MAZDA CX-5`, `BUGATTI BOLIDE`, `KOENIGSEGG JESKO` 등이 각 차량 원본 GLB의 실제 순정 휠을 그대로 사용. 타이어 고무는 짙은 세틴 블랙(`#111316`, roughness 0.78)으로만 정리하고 트레드/노멀맵은 유지.
- **파손 차량 정리**: 소스 UV가 깨진 `MAZDA 3 HATCHBACK`과 `MAZDA MX-5 MIATA`는 로스터에서 완전히 퇴역(세이브 자동 마이그레이션).
- **쇼룸 조명 · 기본 테마**: 기둥 없는 **CINEMATIC GARAGE**를 기본 쇼룸으로 복원. `STUDIO V1`은 노출·키 라이트를 절반 가까이 낮추고 바닥을 다크 사틴으로 바꿔 흰 스포트라이트 얼룩을 제거, 타이어 아래 깊은 컨택트 섀도를 추가.
- **쇼룸 테마 전환 수정**: 테마 설정이 미래 시각 epoch 때문에 버려지던 문제를 고치고 `/racing/config/showroomTheme`에 기록해 모든 유저 화면에 즉시 반영.
- **홈 UI 정리**: `PR` 숫자가 하단 독에 가리지 않도록 플레이트를 위로 올리고, 둥근 프로필 알약을 샤프 프로스트 사각 타일로 교체.

### 새 기능 · 콘텐츠
- **PLAY HUB**: 하단 독은 `GARAGE / 내 차고` · `TUNE / 튜닝`만 남기고, `PLAY / 플레이`를 누르면 `CAREER / 시즌` · `QUICK / 퀵·데일리` · `MULTI / 멀티플레이` + 보조 타일(`RANK · PASS · STYLE · MAIL · DRIVER · PAD · FRIENDS`)이 있는 샤프 프로스트 허브가 열림. 시즌 화면도 간결한 타이포·2px 카드·한 줄 탭·압축 잔액 표시로 정리.
- **영문/한글 이중 라벨**: 주요 버튼·헤더·카테고리·스탯은 굵은 영문 대문자 + 작은 한글 서브라벨.
- **터치 버튼 개별 크기 커스터마이저**: 레이스 중 1:1 라이브 커스터마이저에서 버튼을 탭해 선택(하이라이트)하면 슬라이더가 그 버튼 하나의 크기만 조절해 저장.
- **FRIENDS / 친구 패널**: 닉네임·아이디 검색으로 친구 추가, 요청 수락/거절(알림 도트), 온라인·레이싱 상태, 원탭 멀티 초대, 친구 삭제.
- **멀티플레이 솔로 시작 방지**: 2명 미만이면 방장 시작 버튼 비활성(`상대 대기 중 · 최소 2명 필요`), 카운트다운 중 상대가 나가면 대기실로 복귀.
- **빠른 차량 전환 + CC0 SFX**: 쇼룸 차량 전환 0.20초 크로스 슬라이드 + whoosh, 탭·필터·친구·에러 등 CC0 사운드 확장.
- **신규 CC BY 4.0 차량 6대**: F1 `ALPINE A523`(D) · `ASTON MARTIN AMR23`(C) · `MERCEDES-AMG W14`(A)로 F1 D→S 사다리를 완성하고, 랠리 `VW POLO R WRC`(C) · `FORD FIESTA WRC 2017`(B) · `FORD PUMA RALLY1 HYBRID`(A) 추가.
- **AI 라이벌 LOD 재베이크**: 휠 메시를 절대 깎지 않고 보디만 가볍게 줄여 모든 AI LOD 휠을 온전하게 복원, 새 차량 LOD도 추가.
- **해안 스프린트 정비**: 드론 디오라마를 도로에서 완전히 분리 배치, 스프린트 맵 연장, 피니시 시네마틱은 레이스를 계속 달리며 다양한 앵글(프론트 3/4 · 사이드 · 리어 3/4 · 로우 · 고공)로 전환. 카운트다운 시네마틱 동안 터치 버튼 숨김.

### 캐시/버전
- `?v=21`, `APP_VERSION 21`, `version.json {"v":21,"label":"v20"}`, `sw.js` 캐시 `sprint-v21`.

## v19 — SPRINT 대개편

### 리브랜딩 · 타이틀
- 표시 이름을 **SPRINT**로 통일(`<title>`, 타이틀 스크린, 홈 워드마크, `manifest.json`, README, 크레딧). 라이브 주소 `singmingee.github.io/apex-racing/`는 그대로 유지.
- 타이틀 스크린: 시안 그라데이션 워드마크와 둥근 오렌지 버튼을 걷어내고 **순백 미니멀 이탤릭 `SPRINT` SVG 워드마크**(차량 위, 차를 절대 가리지 않음) + **샤프한 프로스트 다크 글래스 앵귤러 `START ▶`** + 플래그십 히어로 카(`PORSCHE 911 GT3 RS`).

### 한국어 UI · 샤프 플랫 렉트 UI
- 홈 상단/독/상점 라벨 한국어 통일: `상점`, `내 차고`, `튜닝`, `랭킹`, `패스`, `스타일`, `우편함`, `드라이버`, `패드`, `멀티 / 입장`, 상점 스탯 `최고속도 · 가속 · 핸들링 · 니트로`.
- 모든 버튼·타일을 **샤프 플랫 렉트(radius 0–2px) 프로스트 타일**로 개편. 홈 우측은 크게 기울어진 블루-실버 체커 사선 `플레이 / PLAY` 패널, 하단 독은 흰 벡터 아이콘 + 작은 한국어 캡션의 정사각 타일을 촘촘히 배치.
- 상점: 왼쪽 세로 클래스 레일(`전체/D/C/B/A/S`)은 정사각 프로스트 타일(활성 클래스만 은은한 화이트-블루 글로우), 오픈 턴테이블 위 브랜드 크레스트 + 차명 + 얇은 앰버 `RANK` 바 + 아이콘 스탯 행(평평한 숫자 필, `350 › 366`) + 바로 아래 3개의 정사각 타일(`튜닝 · 도색 · 드라이버`), 하단 차량 스트립 최소화, 구매 버튼은 샤프 앵귤러 CTA.
- 전 차량 공통 **단어 중간 줄바꿈 제거**(`word-break: keep-all` + `clamp()`).
- `1024×768`·`844×390` 모두 바운딩박스 겹침 0(자동 검사 통과).

### 보더리스 아케이드 HUD
- 상단 중앙: 큰 이탤릭 디지털 `km/h` + 바로 아래 **곡선 앰버 니트로 아크 바**(오버드라이브 시 시안/바이올렛으로 전환).
- 좌상단 보더리스 `1/8 POS.`, 우상단 `1/1 LAP`(A→B 스프린트는 `XX%`) + 타이머.
- 우측 가장자리 **앰버 이벤트 피드**(노란 언더라인): `PERFECT RUN`, `NITRO PICK-UP xN`, `DRIFT`, `NEAR MISS`, `AIR TIME`, `KNOCKDOWN`.
- 좌하단 **투명 보더리스 벡터 미니맵**(박스 없음), 하단 중앙은 완전히 열어 둠.

### PBR 월드 · 바이옴 PMREM · 새 A→B 해안 스프린트
- 바이옴별 절차적 스카이를 `PMREMGenerator`로 구워 **하나의 환경맵**을 차량 도장·젖은 아스팔트·메탈 가드레일·유리 건물이 공유.
- 월드 소품 전체를 환경광을 받는 `MeshStandardMaterial`로 승격, 도로에 러프니스 변화맵(웜 타이어 그루브·웅덩이 미러 패치), 더블 옐로 라인, 적/백 커브, 메탈 가드레일, 대기 헤이즈 추가.
- **새 A→B 스프린트 2종**: `COAST TUNNEL SPRINT` (`coast_tunnel.glb`, 터널→해안 비스타) · `COAST ROCKS SPRINT` (`coast_rocks.glb`, 해안 절벽 S-벤드). 스테이지 셀렉트에 썸네일과 `%` 진행률로 선택 가능.
- 레이스 체이스 카메라를 약 +0.7m 높이고 +0.8m 뒤로 빼 트랙·코너·라이벌이 지붕 너머로 보임. AI 라이벌은 4바퀴 회전·조향, 코너 테일아웃 드리프트(요 yaw + 바디 롤), 브레이크 라이트 플레어, 부스트 화염, 타이어 스모크를 갖춤.

### 차량 — 전 로스터 휠 포렌식 감사 + 신차 5대
- 휠 소재를 런타임에서 강화: 림은 메탈릭 알로이, 타이어는 짙은 매트 고무(`roughness 0.86~0.90`), 유리는 짙은 틴티드, 도장은 클리어코트 `MeshPhysicalMaterial`(metalness 0.65–0.85, roughness 0.16–0.26, clearcoat 0.95, envMapIntensity 1.35).
- `FERRARI 458 ITALIA` → 초경량 클린 재베이크(25.5k tris, 5-스포크 다크 휠)로 교체. 중복 `FERRARI SF90 SPIDER`는 이미 `FERRARI SF90 STRADALE`로 이전 완료.
- 신규 CC BY 4.0 차량 4대: `LAMBORGHINI VENENO`(S) · `HYUNDAI IONIQ 6 2023`(B, EV 사운드) · `TESLA MODEL 3 2020`(C, EV 사운드) · `TOYOTA COROLLA 2020`(D).
- 디스크 휠·파손 휠 차량(`BMW M4`, `KIA STINGER`, `ASTON VANTAGE GT3`, `MAZDA CX-5`, `BUGATTI BOLIDE`, `KOENIGSEGG JESKO`)은 클린 OEM 알로이 휠 팩을 기본 장착해 고무 타이어 + 스포크 림으로 정리, 스트라이프 오염 차량(`MAZDA 3`, `MERCEDES W202`, `MAZDA MX-5`)은 리버리 정리.

### 사운드 — CC0 펀치 팩
- **HoaKit UI SFX Pack**(293 files, CC0 1.0) + **QuietStack CC0 SFX Starter**(CC0 1.0)에서 26종을 MP3 128k 모노로 변환(`assets/audio/sfx/v19/`): 클릭·전환·확인·구매·부스트·니트로·체크포인트·카운트다운·임팩트·크래시 등.

### 쇼룸
- 새 기본 쇼룸 **스튜디오 V1**(`showroom_studio_v1.glb`, CC BY 4.0) — 기둥 없는 블랙 타일 터널 + LED 리브. 기존 사용자는 자동 이전.
- **블루 턴테이블**(`showroom_blue_turntable.glb`, CC BY 4.0) 추가 — 내장 전시차 제거, 블루 링 턴테이블·우드 월·소프트박스만 유지. 스타일 모달 `쇼룸` 탭에서 선택.
- 기둥 제거한 `CINEMATIC GARAGE` 유지. 8개 홈 히어로 컷을 조이고, 방 벽/기둥에 카메라가 가려지면 레이캐스터가 카메라를 앞으로 당겨 절대 벽·빈 바닥 컷이 나오지 않음.

### 캐시/버전
- `?v=20`, `APP_VERSION 20`, `version.json {"v":20,"label":"v19"}`, `sw.js` 캐시 `sprint-v20`.

## 실행 · 구조

```
index.html            단일 페이지 (타이틀 · 홈 · 상점 · 레이스 HUD · 모달)
css/style.css         전체 스타일 (v20 블록이 마지막)
js/game.js            레이스 루프 · HUD · 타이틀/홈/상점 로직
js/world.js           월드 빌더 (PBR 바이옴 PMREM · 도로 · 배경 디오라마)
js/tracks.js          트랙 정의 (apexgp · touge · harbor · canyon · rain · monaco · nord · metro · coast · coast_rocks)
js/career.js          스테이지 · 시즌
js/garage.js          차량 로스터 · 경제 · 세이브
js/car.js / models.js GLB 차량 로더 · 휠 리그 · 소재 · AI 팩
js/showroom.js        쇼룸(시네마틱 가라지 기본 · 스튜디오 V1 · 블루 턴테이블 등) · 카메라
js/audio.js           WebAudio 엔진 · SFX · BGM
assets/models/        차량 · 쇼룸 GLB (Draco)
assets/models/env/    해안 드론맵 · 배경 디오라마 GLB
assets/audio/sfx/v19/ CC0 SFX (MP3)
assets/models/lod/    AI 라이벌 LOD (휠 무손실)
assets/CREDITS.md     에셋 출처 · 라이선스
```

- 로컬 확인: `python3 -m http.server 8080` 후 `http://localhost:8080/`.
- 배포: `main` 브랜치 push → GitHub Pages.

## 라이선스 · 크레딧
차량·맵·쇼룸·사운드의 출처와 라이선스(CC BY 4.0 / CC0 1.0)는 [`assets/CREDITS.md`](assets/CREDITS.md)에 정리되어 있습니다.
