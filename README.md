# 바람상점

## 소개

바람상점은 상품 목록, 상품 검색, 장바구니를 연습하는 교육용 쇼핑몰입니다. 실제 결제는 없고 개인정보도 저장하지 않습니다.

## 파일 역할

| 파일 | 역할 |
|---|---|
| `.env.example` | 환경 변수 예시 파일입니다. |
| `.github/copilot-instructions.md` | Copilot이 이 저장소에서 따를 작업 규칙입니다. |
| `.github/workflows/ci.yml` | 테스트를 실행하고, `main`에 올리면 GitHub Pages에 배포합니다. |
| `.gitignore` | Git에 올리지 않을 파일과 폴더를 정합니다. |
| `app.js` | 상품 목록, 검색, 장바구니 화면을 연결합니다. |
| `cart.js` | 장바구니 수량과 가격 합계를 계산합니다. |
| `docs/비밀값_점검표.md` | 저장소의 비밀값 점검 결과를 기록합니다. |
| `docs/장애보고서_v2.md` | 수량 입력 장애와 조치 내용을 기록합니다. |
| `images/ecobag.png` | 에코백 상품 이미지입니다. |
| `images/mug.png` | 머그컵 상품 이미지입니다. |
| `images/note.png` | 노트 상품 이미지입니다. |
| `index.html` | 쇼핑몰 화면의 기본 구조입니다. |
| `package.json` | 실행 및 테스트 명령을 정합니다. |
| `products.json` | 상품 이름, 가격, 이미지 경로를 담습니다. |
| `search.js` | 상품 검색 기능을 처리합니다. |
| `storage.js` | 브라우저 저장소에 장바구니를 저장하고 불러옵니다. |
| `style.css` | 쇼핑몰 화면의 모양을 정합니다. |
| `tests/cart.test.js` | 장바구니와 가격 계산을 테스트합니다. |
| `tests/search.test.mjs` | 상품 검색을 테스트합니다. |
| `tests/storage.test.mjs` | 장바구니 저장과 불러오기를 테스트합니다. |
| `README.md` | 프로젝트 사용 방법을 안내합니다. |

## 준비

- Windows
- VS Code
- Node.js 22 이상
- Git

## 실행

VS Code Copilot에게 다음과 같이 요청합니다.

> 이 쇼핑몰을 내 컴퓨터에서 볼 수 있게 띄워 줘

또는 VS Code 터미널에서 다음 명령을 실행하고, 터미널에 표시된 로컬 서버 주소를 엽니다.

```powershell
npm start
```

`index.html`을 더블클릭해서 열지 마세요.

## 테스트

```powershell
npm test
```

PowerShell에서 `npm` 실행이 막히면 다음 명령을 사용합니다.

```powershell
npm.cmd test
```

현재 테스트는 20개입니다.

## 배포

요청된 배포 대상은 Azure Static Web Apps입니다. 하지만 현재 `.github/workflows`에는 Azure 배포 파일이 없습니다. 저장소의 `.github/workflows/ci.yml`은 GitHub Pages에 배포하므로, Azure 배포 설정은 확인 필요입니다.

| 설정 | 값 |
|---|---|
| 앱 위치 (`app_location`) | 확인 필요 |
| 출력 위치 (`output_location`) | 확인 필요 |
| `skip_app_build` | 확인 필요 |
| 배포 주소 | 【여기에 내 배포 주소】 |

## 장애 사례

[장애 보고서 v2](docs/장애보고서_v2.md)

## 한계

실제 결제, 회원 기능, 주문 접수는 없습니다. 브라우저에 표시되는 합계는 보여 주기용입니다. 실제 서비스에서는 서버에서 가격과 합계를 다시 계산해야 합니다.
