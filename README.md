# 🏁 SPRINT — 3모드 3D 웹 아케이드 레이싱

Three.js WebGL 기반의 3모드 3D 아케이드 레이싱 **SPRINT**입니다. 트랙·스카이·사운드는 절차적으로 생성되고, 차량·쇼룸·인트로 시네마틱·해안 드론맵은 실사 `.glb` 에셋으로 구성됩니다.

- **라이브**: https://singmingee.github.io/apex-racing/
- **저장소**: https://github.com/Singmingee/apex-racing

## v26 — 음원 전용 패치 · 결승 시네마틱 비트 10곡 무한 루프 · 레이싱↔시네마틱 크로스페이드 · BGM 바

### 결승 시네마틱 짝꿍 비트 루프 (`js/bgm.js`)
- **비트 10곡** (`assets/audio/beats/beat_01_windwaker.mp3` … `beat_10_play_for_real.mp3`, 7.2 MB): 통합 라우드니스 **−15 LUFS** 기준으로 정규화(−10.8~−16.5 → −15.2±0.1 LUFS, 진폭 편차 5.4 dB → 1.7 dB, true peak −5.2 dBFS 이하, 클리핑 0, 태그/메타데이터 제거).
- **1:1 매칭**(크로마 지문 매칭으로 곡별 확인): `RACE 04 STAMINA ↔ beat_07`, `RACE 07 ROCKSTEADY ↔ beat_08`, `RACE 08 WINDWAKER ↔ beat_01`, `RACE 10 ETUDE ↔ beat_02`, `RACE 11 SILVER SURFER ↔ beat_09`, `RACE 18 PLAY FOR REAL ↔ beat_10`. (`RACE_BEAT_PAIR`)
- **레이싱 → 결승 시네마틱**: 보컬 BGM이 이퀄파워(cos)로 페이드아웃하면서 짝꿍 비트가 이퀄파워(sin)로 페이드인 → `AudioBufferSourceNode(loop=true)` + **앞뒤 무음 트림** + **비트 길이 정렬**(BPM 기준 정수 박자) + **4박자 꼬리→머리 이퀄파워 크로스페이드**가 베이크된 루프 버퍼로 **계속하기를 누를 때까지 한 곡만 무한 루프**.
- **짝꿍 비트가 없는 곡**: 억지로 다른 비트를 틀지 않고 평소처럼 레이싱 플레이리스트가 이어서 다음 곡으로 자연 전환.
- **계속하기 → 결과**: 비트가 0.8 s 페이드아웃하고 레이싱 플레이리스트가 다시 페이드인.
- **볼륨/음소거**: 공유 `AudioContext`(RaceAudio)의 `GainNode`로 비트 볼륨 제어 — BGM 볼륨 슬라이더 · 음소거 토글(SND/M) · duck과 연동. 단일 활성 소스만 추적(`_beatSrcCount`)해 중복 재생 0, `visibilitychange`/`pagehide`에서 컨텍스트 suspend·복귀 시 resume.
- **홈 ⇄ 레이싱 전환**: 플레이리스트 종류가 바뀔 때도 2채널 이퀄파워 크로스페이드(프리밍된 채널, iOS Safari 안전).

### BGM UI
- **홈 BGM 바**: 지금 재생 중인 곡 태그/제목/번호(`01/07`) · **다음 곡 ⏭** · **음소거**. 비트 루프 중에는 다음 곡 잠김(`BEAT LOOP`, 버튼 비활성).
- **설정**: `재생 중 · …` + 다음 곡, `시네마틱 비트` 선택(10곡, 매칭 RACE 번호 표시) + 미리듣기(무한 루프, 설정을 닫으면 정지).
- 레이아웃: `1024×768`·`844×390`·`844×280` 겹침 0 px(844×280은 하단 도크 위로 자동 배치).

### 검증 · 캐시/버전
- 헤드리스 Chromium QA: 10곡 디코드/루프 베이크·HTTP 200(10/10), 크로스페이드 수치 추적, 무한 루프(1루프 초과 후 동일 소스 유지), 중복 소스 0, 뮤트/볼륨 GainNode, pagehide/ pageshow, 미매칭 곡·미리듣기·계속하기, UI 겹침 0(3 뷰포트), 콘솔 에러 0.
- **캐시/버전**: `?v=27`, `APP_VERSION 27`, `version.json {"v":27,"label":"v26"}`, `sw.js` 캐시 `sprint-v27`.

## v25 — A→B 피니시 스테이지 개편 · 차량 충돌 히트박스 · 터널/하늘 정리 · 엔진 프로파일 · 그리드/차선/차고 정비

### A→B 완주 연출 (연속 전환)
- **프리웜 스테이지**: 레이스 진행도 90%에서 `prewarmAbStage()` — 캔버스 텍스처·셰이더를 미리 준비해 결승선 통과 시 0 ms 히치.
- **휩줌 컷(0.24 s) + 실제 주행 통과**: 차가 속도를 이어받아 무대 위를 실제로 전진(바퀴 회전·브레이크·부스트·동적 그림자)하며 대각선 체커 결승선을 직접 통과, 「{닉네임} 완료!」→「{순위}위!」→ Victory/Rewards로 직행. LED 이퀄라이저 월·반사 바닥.
- **런오프 100 m**: 모든 A→B 스프린트 코스에 결승선 뒤 100 m 도로·가드레일·가로등을 연장(`tracks.js` `RUNOFF_M`, `finishS = L - 100`) — 끝 벽이 보이지 않음.
- **오픈 코스 1랩 강제 + 완주 가드**: `launchRace`가 `track.sprint`면 항상 `totalLaps = 1`, `onLapComplete`도 스프린트 1회 통과 시 무조건 완주(3랩 선택으로 인한 100% 정체 방지).

### 충돌 · 그리드 · 주행 감각
- **차량 캡슐 충돌**(`resolveCarCollisions`): 플레이어↔AI, AI↔AI 매 틱 분리(밀어내기 + 스침 튕김 + 충돌음/스파크/흔들림). 차끼리 끼지 않음.
- **그리드**: 최소 횡간격 2.7 m 보장(불가 시 단일열), 카운트다운 동안 AI를 그리드에 고정.
- **CITY OVERPASS**: 도로 폭 7.6 m, 주행선 우측 차선 +1 m, 8대 3·2·1 그리드.
- **크랩워크 제거**: 직진에서 steer 0이면 벽 접촉 yaw·슬립이 0.25–0.4 s 내 정렬, 벽쪽 조향 감쇠.
- **피니시 시네마틱**: 등수 배지 중앙 2 s 후 페이드아웃, `하이라이트 보기`는 보상 단계에서만, `계속하기` 흔들림 제거.

### 트랙 · 사운드
- **APEX GRAND PRIX**: 하늘을 덮던 초록 지형 백드롭(bd_overpass) 제거, 아스팔트 `normalScale` 0.65→0.30(젖은 0.26).
- **터널**: 내부 자체발광 벽/천장 + LED 천장 스트립 + 입·출구 포털 발광 프레임.
- **엔진 프로파일**(`ENG_PROFILE`): F1 스크리머 / V12·V10 하울 / V8 GT3 럼블 / 랠리 터보 I4(플러터) / EV 휘잉, 레이스 볼륨 복원(피니시에선 0).
- **화살표**: 프로시저럴 맵 코너 화살표 벽(11–12개/맵) + GLB 맵 경로 가이드 유지.

### 차량 · 차고
- **CINEMATIC GARAGE**: 바닥 접시 프롭 4개 물리 제거(재굽기).
- **Aston Martin V12 Vantage GT3**: mat_72/73에 메탈릭 휠 역할 + 건메탈 matFix.
- **LaFerrari**: 타이어 사이드월 링 추가(#16181c 매트).
- **재굽기**: lamborghini_veneno, hyundai_ioniq_6, toyota_corolla_2020, tesla_model_3(v19 원본→`wheel_sane=False`).
- **로스터**: SPRINT 플레이스홀더 3종(VXR-12, E-GT, LMDH) 제거.
- **맵 카드**: `assets/maps/city.jpg` 새 경로·화살표로 재촬영.
- **캐시/버전**: `?v=26`, `APP_VERSION 26`, `version.json {"v":26,"label":"v25"}`, `sw.js` 캐시 `sprint-v26`.

## v24 — 트랙 높이 정렬 · CITY 우측 차선 · 경로 안내 & 이탈 복귀 · 바퀴 재굽기

### 트랙 높이 · 주행선
- **GRAND PRIX RACEWAY**: 아스팔트 상판이 모델 y≈-0.20(월드 0.97 m)인데 경로 높이는 0~0.09 m로 추출돼 차가 도로 아래로 파묻히던 문제 수정 — `roadmaps.js` racetrack `elev` 461개를 0.97 m로 통일.
- **CITY OVERPASS**: 경로 중심선이 중앙분리대(가로등) 위를 지나던 것을 우측 차선 중심으로 이동(분리대 기준 +3.5 m, 곡률 유지 위해 smoothing), 차선 높이로 `elev` 재추출, 도로 폭 15.2 → 5.8 m. 지도 카드 `assets/maps/city.jpg` 은 그대로.
- **CHERRY MOUNTAIN**: 전 구간 도로면 레이캐스트 재검증(평균 오차 0.06 m) 후 스타트/미드레이스 재촬영, `assets/maps/cherry.jpg` 갱신.
- 맵 카드 갱신: `assets/maps/racetrack.jpg`, `assets/maps/cherry.jpg`.

### 경로 안내 & 코스 이탈 복귀 (GLB 도로 맵 5종)
- **코너 화살표 홀로그램 벽**: `world.js` `addRouteGuidance()` — 곡률(|kappa|≥0.011) 구간 바깥쪽에 청록(완만한 코너)·호박(날카로운 교차로) 화살표 벽을 병합 메쉬 1 draw call로 세움(스크롤 애니메이션).
- **도로 위 진행 방향 화살표**: 26 m 간격으로 도로면 +0.07 m에 청록/호박 화살표 쿼드(병합, 은은한 펄스).
- **OFF TRACK 복귀**: `game.js` `checkOffCourse()` · `startRouteRecovery()` · `updateRouteRecovery()` — 코스 가장자리에 1.55 s 이상 붙어 있거나(이탈) 6 m/s 이상 역방향이면 "OFF TRACK · 복귀 중…" 토스트 후 0.42 s 글라이드로 가장 가까운 중심선 정방향(속도 16 m/s ≈ 58 km/h, 0.9 s 무적)으로 복귀. `?q` 상태에 `offT/recT` 추가.
- 대상: `tr.glbRoad` 트랙 전체(CITY OVERPASS · DESERT CIRCUIT · GRAND PRIX RACEWAY · CHERRY MOUNTAIN · TOUGE PASS · COAST CLIFF).

### CINEMATIC GARAGE 바닥 접지
- `showroom.js`: `CAR_GROUND.cinematic_garage` -0.062 → **0**(실측 콘크리트 바닥 y=0.000).
- 차종별 정밀 접지(`measureCarContact`): 휠 메쉬 `Box3.setFromObject(o, true)`로 차축 기울기(pitch, ±0.03 rad)와 최저점 lift를 측정해 타이어가 바닥에 정확히 닿게 배치(LaFerrari pitch -0.0108 rad 등). `carSeatY()`를 배치·스왑·미러에 일관 적용.

### 휠 재굽기 (원본 GLB에서 재베이크)
- `wheel_sane` 필터가 휠 노드의 상단(0.46·H 초과) 삼각형을 body로 떼어내 타이어가 조각나 보이던 버그 — `wheel_sane=False`로 재구움: Lamborghini Revuelto, Porsche 911 GT3 RS, Lamborghini Huracán STO, Pagani Huayra R Evo, Bugatti Bolide, McLaren 720S GT3, Audi R8, Mazda RX-7 FD, Kia Stinger, Hyundai Elantra N, F1 SF-23/RB19/McLaren MCL60, Koenigsegg Jesko, Pagani Huayra, Audi Sport Quattro, Nissan GT-R R35.
- **Aston Martin V12 Vantage GT3**: 이름 기반 휠 분리(`mat_72/73 rim · mat_221/222 tire · mat_9/10 brake · mat_220 caliper`), 흐릿한 휠 디스크(`mat_46`) 제거, 휠 머티리얼 PBR 정리(텍스처 제거).

### 캐시/버전
- `?v=25`, `APP_VERSION 25`, `version.json {"v":25,"label":"v24"}`, `sw.js` 캐시 `sprint-v25`.

## v23 — 실제 게임 트랙 GLB 4종 · 프로시저럴 맵 대개편 · iPad 광점 노이즈 제거

### 다운로드 게임 트랙 4종 (실제 모델링 도로면 그대로 주행)
- **DESERT CIRCUIT** — 저폴리 사막 서킷 GLB. 946 m 폐쇄 코스 · 16 m 도로 · 선인장·야자·붉은 바위·체커 스타트 박스. `MAT_ASPHALT`(무텍스처 흰색)를 햇볕에 탄 아스팔트로 보정, 3,856개 노드를 재질별 25개 메시로 병합.
- **GRAND PRIX RACEWAY** — 그랑프리 서킷 디오라마 GLB. 922 m 폐쇄 코스(×2.6 스케일) · 피트 빌딩·관중석·캐치 펜스·적/백 커브. 511개 노드를 60개 메시로 병합, 순흑색 아스팔트를 다크 그레이로 보정.
- **CITY OVERPASS** — 도심 도로망 GLB. 1.89 km 폐쇄 코스(우측 직선 · 고가램프→교량 데크→하강 램프) · 차선·횡단보도·가로등·난간·교량 받침. 텍스처 10장을 1024 px JPEG로 재압축(47.7 → 25.6 MB).
- **CHERRY MOUNTAIN** — 벚꽃 산악 도로 GLB. 1.99 km A→B 업힐 스프린트(0 → 174 m 상승) · 원본 START 아치 · 스위치백 구간.
- 중심선·높이는 각 GLB의 실제 아스팔트 메시에서 직접 추출(가짜 프로시저럴 도로 리본 없음). 커리어 8스테이지 · 퀵 레이스 · 멀티 맵 풀에 추가.
- 검수 후 제외: `forest_loop_raceway`(2D 이미지 빌보드 2장뿐) · `sci-fi_highway`(19×59 m 단일 박스 디오라마).

### 프로시저럴 맵 대개편 (TOUGE · CANYON · RAIN/DOWNTOWN · HARBOR · APEXGP · MONACO · METRO)
- **PBR 아스팔트**: 절차적 노멀맵(골재 마이크로 그레인) + 러프니스맵(타이어 그루브·물웅덩이) + 레이싱 라인 다크닝, 젖은 테마는 반사 광택 강화.
- **트랙사이드 키트**: 커브 에이펙스 적/백 커브(래리·스트리트 테마), 스트리트 서킷 캐치 펜스+기둥, 기존 가드레일·간판·램프 유지.
- **수목**: 원뿔형 트리를 3단 구형 레이어드 캐노피로 교체(TOUGE·RAIN·APEXGP).
- **스카이돔**: 하늘 그라데이션 + 지평선 헤이즈 + 원경 능선 실루엣 + 태양/달 글로우 — 하드 밴드 컷 없는 대기 연출.

### iPad Safari 광점 노이즈(스페클) 제거
- Canvas2D 방사형 그라디언트가 iPad에서 디더링되어 시작등·테일램프·구름 주변에 보라/주황 점으로 보이던 문제를 **해석적(analytic) 픽셀 계산 글로우·구름·달·그림자 텍스처**로 교체해 근본 제거.

### 밸런스 점검 (#23981)
- 오토파일럿 실측: 스타터 GR YARIS로 `drift-1` P3(+0.6 s, AI 절대 난이도 1.0 기준) · 실제 스테이지 aiSkill 0.84~0.86에서는 니트로 없이도 우승 가능. `street-1` 코롤라 P4(+0.35 s, aiSkill 0.85). AI 러버밴드 ±5~6%로 근접 레이스 유지.

### 캐시/버전
- `?v=24`, `APP_VERSION 24`, `version.json {"v":24,"label":"v23"}`, `sw.js` 캐시 `sprint-v24`.

## v22 — AI 바퀴 재굽기 · A→B 피니시 스테이지 · 니트로 VFX · 홈/DEALS 티커 · CC0 사운드

### AI 상대 차량
- **AI LOD 휠 재구성**: 멀리서 보이는 상대 차의 바퀴가 종잇장처럼 찢어져 보이던 인덱스 버퍼 누락을 고치고, 휠 노드만 정확히 분리해 리짓(rig)하도록 재작성. 타이어는 무광 블랙, 림은 메탈릭 실버 재질로 통일.
- **선명한 상대 차 도색**: 어두운 차콜 대신 펄 화이트 · 크림슨 레드 · 코발트 블루 · 레이싱 옐로 · 메탈릭 실버 · 선셋 오렌지 · 브리티시 그린의 글로시 컬러 7종으로 교체.
- 차량 방향(전방 +Z) 전수 감사 — 랠리 VW Polo R의 반대 방향 모델을 수정했고, AI LOD 키 누락(`huracan_sto`)도 정리.

### 결승 연출
- **A→B 스프린트 피니시 스테이지**: 결승선을 넘으면 0.3초 페이드로 전용 무대(글로시 스테이지 플로어 + 대각선 화이트 체커 스트립 + 블루→민트 LED 페스티벌 월·이퀄라이저 바)로 전환, 차량이 3/4 히어로 포즈로 미끄러져 들어오며 **"{드라이버} 완료!" → "{순위}위!"** 가 터진 뒤 바로 승리·보상 화면으로 이어집니다. (프로시저럴 스프린트 코스의 종료 지점 판정도 함께 수정되어 코스트/메트로 스프린트가 정상 완주됩니다.)
- **서킷 피니시 시네마틱 재구축**: `front 3/4 hero → front wheel·caliper → side profile → grille·headlight → rear wide 3/4 → aerial orbit → rear exhaust → horizon pan → front low orbit → rear high pullback` 10컷. 풀카가 화면 중앙에 들어오도록 카메라 리그를 다시 설계하고 부드러운 글라이드로 전환.
- 하이라이트 리플레이 카메라도 확장(trackside · low curb · front low · heli).

### 니트로 VFX
- 배기구에 정확히 붙은 트윈 플레임 콘(블루-시안 + 화이트 코어, 풀 부스트 시 앰버-바이올렛), 발사 순간 충격파 링 + 배기 스파크, 스피드 라인·엣지 글로우 비네트, FOV 펀치·카메라 풀백 강화.

### 사운드
- 결승 팡파레(`prestige` + `confirm_chime`), 니트로 발사 부밍 + 제트 whoosh 레이어, 충돌 메탈 임팩트 레이어 추가.
- 피니시 시네마틱·A→B 스테이지 동안 BGM을 최대(1.0)로 올리고 엔진음을 완전히 낮춤.
- **크레딧**: HoaKit UI SFX Pack (CC0 1.0) · QuietStack CC0 SFX Starter (CC0 1.0) · Blipforge Free SFX Sampler (CC0) · Kenney Interface Sounds (CC0).

### 홈 · UI
- 홈 상단 바를 옵시디언 글래스(36px·12px 라운드·헤어라인)로 통일, 하단 가독성 스크림 보강.
- 차량 배지·타이틀 블록 정리(줄바꿈 클리핑 수정, `‹ ›` 전환 버튼을 PR 행에 나란히 배치).
- GARAGE/CARS/TUNE 도크를 옵시디언 글래스 + 시안 액티브 헤어라인으로.
- PLAY 패널을 다크 스모크 글래스 + 미세 카본 체크 + 아이시 대각선 헤어라인으로 교체.
- **DEALS 로테이팅 티커**: 자동 중앙 팝업 대신 우측 상단 미니 티커(약 236px, 12px 라운드)가 4초마다 활성 특가를 크로스페이드 + 리셋 카운트다운 표시. 탭하면 전체 특가 모달.
- 버튼·칩 12–14px, 모달 16px 라운드로 통일.
- `#camDip`을 `#app` 내부 canvas 바로 위 레이어(z 5)로 옮겨 3D 배경만 어두워지고 홈 UI는 절대 가려지지 않도록 고정.
- 844×390 가로 화면: 가라지 기둥이 히어로 차를 가리지 않도록 카메라 아크·시프트 조정, 상단 바·티커·타이틀·도크·PLAY 패널 컴팩트 배치.
- `blue_turntable` 쇼룸 테마 숨김(내장 쿠페 셸이 차량을 가리던 문제 — 저장된 사용자는 cinematic_garage로 자동 폴백).
- **캐시/버전**: `?v=23`, `APP_VERSION 23`, `version.json {"v":23,"label":"v22"}`, `sw.js` 캐시 `sprint-v23`.
- **WHAT'S NEW**: v22 변경 요약 팝업(버전당 1회 표시).

## v21 — 실사 스캔 도로 주행 · 주간/일일 특가 · 리얼 조작감

### 실사 스캔 도로 주행 (TOUGE PASS SPRINT)
- **다운로드 맵 GLB의 실제 도로 메쉬 위를 그대로 달립니다.** `mountain_road_touge.glb` 스캔에서 실제 도로 중심선·고저차를 추출해 790m 다운힐 코스(헤어핀 3개, 낙차 약 95m)를 구성하고, 차량은 별도 절차 리본이 아니라 스캔된 아스팔트 표면(`elevAt`) 위에서 주행합니다.
- **노면 마이크로 디테일**: 실제 도로 중심선·높이를 그대로 따라가는 얇은 컨포멀 타막 셰이더(미세 아스팔트 그레인, 타이어 라인, 선명한 흰색 엣지 라인·점선 중앙선, 가장자리 페더링)를 얹어 운전석 높이에서도 노면이 또렷하게 보입니다. 실사 스캔 텍스처는 4K로 재인코딩·보정하고 GPU에서 4–8× 비등방성 필터링을 적용합니다.
- **부드러운 스카이 돔**: 스캔 맵 배경을 절차적 스카이 셰이더(부드러운 지평선 헤이즈 + 먼 능선 실루엣)로 구성해 거친 수평 띠 없이 자연스럽게 이어집니다.
- **A→B 스프린트 전용 규칙**: 결승선(700m 지점) 통과 후에도 실제 도로 90m가 남아 있어 피니시 시네마틱이 도로 위에서 매끄럽게 이어집니다. 최후의 승자·감염 등 서킷 전용 규칙은 기존 서킷 맵을 그대로 사용합니다.
- 시즌 스테이지 `street-27 TOUGE PASS SPRINT` · `drift-27 TOUGE PASS RALLY`, 퀵 레이스·멀티 랜덤 풀에 추가되었습니다.

### 주간 · 일일 특가 (DEALS / 특가)
- **WEEKLY CAR**: 매주 월요일 00:00 (KST) 갱신. 미보유 D–A 클래스 차량 1대를 15~25% 할인(CR). 카운트다운 `D-N HH:MM`. S 클래스는 할인 대상이 아닙니다.
- **DAILY BUNDLE**: 매일 자정 00:00 (KST) 갱신. 부품 번들 2종(CR 번들 20~35%, GEM 번들 15~25%) 특가, 카운트다운 `HH:MM:SS`.
- 홈 상단 `SHOP` 아래 컴팩트 **`DEALS 특가`** 배지(오늘 안 본 경우 알림 도트 + 자정 카운트다운)와 상세 모달, 하루 한 번 뜨는 **오늘의 특가 팝업**(`오늘 그만 보기` 체크, PLAY·레이스를 절대 가리지 않음).
- 부품 상점 상단 `DEALS` 배너 + 4×2 부품 그리드, 차량 딜러십에서도 주간 특가 차량 가격·배지가 자동 적용됩니다.

### 리얼 조작감
- **속도 감응형 조향**: 저·중속은 민첩한 턴인, 고속은 안정된 아크. 클래스별 조향 랙·그립·에어로 다운포스 계수(D 해치백 → S/A GT → F1 고다운포스 → 랠리 루즈한 로테이션).
- **무게 이동**: 제동 시 앞코 다이브 + 앞바퀴 그립 상승, 가속 시 뒤 스쿼트 + 구동 그립 상승(차체 피치·롤에도 반영).
- **점진적 그립 → 슬립 → 드리프트**: 슬립 각 피크 이후 그립이 부드럽게 풀리고, 하드 브레이크+조향 시 트레일 브레이킹 로테이션으로 자연스럽게 미끄러지며, 카운터스티어로 깔끔하게 복귀합니다.

### UI 개편
- **홈**: 오른쪽 가장자리 풀하이트 대각선 체커드 `PLAY / 플레이` 패널, 그 위 `DEALS 특가` 배지. 상단 `SHOP 상점`은 다크 프로스트 글래스, `GUEST · 로그인`은 미니멀 모노크롬 칩으로 정리하고 장식 쉴드 배지를 제거.
- **PLAY HUB**: 3개 대형 카드에 실제 트랙 아트·다이애고널 스트릭·뱃지(`D→S STAGES` · `DAILY CR` · `LIVE 2P+`)를 입히고 `ENTER ▶`를 별도 행으로 분리해 겹침 제거, 배경을 불투명하게 정리.
- **PARTS SHOP**: 깊은 다크 모터스포츠 배경, 간결한 인벤토리 칩(`엔진 · 브레이크 · 타이어·서스 · 니트로·부스트`), 통일 팔레트(흰색/실버 타이틀 · AMBER=CR/주간 · CYAN=GEM/일일), `부족` 버튼만 소프트 레드 아웃라인, 8카드 4×2 그리드, 상단 `PARTS n / 보유 부품` 칩.
- **CAR SHOP**: 탭을 큰 영문 + 작은 한글 + 카운트 배지로 정리하고 상점/홈 중복 버튼 제거, 클래스 레일은 큰 글자 + 모서리 카운트만 남김, `OWNED n / 50` 칩, 로딩 중 밝은 스튜디오를 다크 건메탈로 톤 다운.
- **버튼 라운딩**: 홈·PLAY HUB·상점 전역의 각진 2px 모서리를 8–10px 모던 라운딩으로 완화(헤어라인 보더 유지).
- **쇼룸**: `CINEMATIC GARAGE` 바닥 높이에 맞춰 차량 접지를 테마별로 보정, `BLUE TURNTABLE`에 박혀 있던 거대 내장 차체 메시 제거.
- **AI LOD**: 라이벌 LOD 소재를 불투명·양면 렌더로 고정해 휠이 비쳐 보이지 않게 보강.
- **WHAT'S NEW**: v21 변경 요약 팝업(버전당 1회 표시).
- **캐시/버전**: `?v=22`, `APP_VERSION 22`, `version.json {"v":22,"label":"v21"}`, `sw.js` 캐시 `sprint-v22`.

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
