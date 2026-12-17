# 바람상점

## 소개

바람상점은 상품 목록, 상품 검색, 장바구니, 회원 기능을 연습하는 교육용 쇼핑몰입니다. 실제 결제는 없으며, 회원 정보는 로컬 SQLite 데이터베이스에 저장됩니다.

## 파일 역할

| 파일 | 역할 |
|---|---|
| `.env.example` | 환경 변수 예시 파일입니다. |
| `.github/copilot-instructions.md` | Copilot이 이 저장소에서 따를 작업 규칙입니다. |
| `.github/workflows/ci.yml` | 변경사항의 테스트를 실행합니다. |
| `.gitignore` | Git에 올리지 않을 파일과 폴더를 정합니다. |
| `account-recovery.js` | 아이디 찾기와 비밀번호 찾기 이메일 확인을 처리합니다. |
| `app.js` | 상품 목록, 검색, 장바구니 화면을 연결합니다. |
| `cart.js` | 장바구니 수량과 가격 합계를 계산합니다. |
| `database.js` | SQLite 데이터베이스와 상품 조회, 회원 비밀번호 갱신을 처리합니다. |
| `docs/비밀값_점검표.md` | 저장소의 비밀값 점검 결과를 기록합니다. |
| `docs/장애보고서_v2.md` | 수량 입력 장애와 조치 내용을 기록합니다. |
| `images/ecobag.png` | 에코백 상품 이미지입니다. |
| `images/mug.png` | 머그컵 상품 이미지입니다. |
| `images/note.png` | 노트 상품 이미지입니다. |
| `index.html` | 쇼핑몰 화면의 기본 구조입니다. |
| `login.html` | 로그인 화면 초안입니다. |
| `login.js` | 회원 이메일과 비밀번호를 확인하고 로그인 닉네임을 홈 화면에 전달합니다. |
| `package.json` | 실행 및 테스트 명령을 정합니다. |
| `password-reset.html` | 가입 이메일에 연결된 새 비밀번호 입력 화면입니다. |
| `password-reset.js` | 테스트용 비밀번호 변경을 처리합니다. |
| `products.json` | 최초 SQLite 데이터베이스를 만들 때 사용하는 상품 초기 데이터입니다. |
| `recovery.html` | 아이디·비밀번호 찾기 화면입니다. |
| `search.js` | 상품 검색 기능을 처리합니다. |
| `server.js` | 로컬 웹 서버와 상품·회원 API를 제공합니다. |
| `signup.html` | 회원가입 화면 초안입니다. |
| `signup.js` | 회원가입 정보를 검증·저장하고 이메일 중복 확인 및 Kakao 주소 검색을 처리합니다. |
| `storage.js` | 브라우저 저장소에 장바구니를 저장하고 불러옵니다. |
| `style.css` | 쇼핑몰 화면의 모양을 정합니다. |
| `tests/cart.test.js` | 장바구니와 가격 계산을 테스트합니다. |
| `tests/database.test.js` | SQLite 상품 API와 서버 동작을 테스트합니다. |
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

현재 테스트는 27개입니다.

## 데이터베이스

앱을 처음 실행하면 `data/shop.sqlite` 파일과 상품 테이블이 자동으로 생성되고, `products.json`의 상품 3개가 초기 데이터로 저장됩니다. 이후 화면은 `/api/products`를 통해 SQLite 데이터를 읽습니다. SQLite 파일은 로컬 개발용 데이터이므로 Git에 포함되지 않습니다.

같은 데이터베이스에 회원 정보를 위한 `member` 테이블도 생성됩니다. 회원가입 화면은 필수 입력값을 확인한 뒤 이름, 닉네임, 이메일, 비밀번호 해시, 연락처, 기본 주소와 상세 주소를 결합한 주소를 저장합니다. 비밀번호는 평문 대신 `password_hash`에 scrypt 해시로 저장합니다. 테스트용 비밀번호 변경은 이메일 인증 없이 처리되므로 로컬 개발 환경에서만 허용되며, `NODE_ENV=production`인 서버에서는 사용할 수 없습니다. 로그인 성공 시 이메일과 일치하는 회원 행의 닉네임을 홈 우측 상단에 표시하며, 로그아웃을 누르면 표시를 초기화합니다. 닉네임은 현재 브라우저 탭의 `sessionStorage`에 유지됩니다.

회원가입 주소 찾기는 [Kakao 우편번호 서비스](https://postcode.map.kakao.com/guide)를 사용합니다. 별도 API 키 없이 무료로 사용할 수 있으며, 주소 선택 시 우편번호 서비스의 도로명 또는 지번 주소가 입력란에 채워집니다. 인터넷 연결이 필요합니다.

## 배포 한계

GitHub Pages는 Node.js API 서버나 SQLite 데이터베이스를 실행할 수 없어 이 버전의 앱을 그대로 배포할 수 없습니다. 배포하려면 Node.js 서버와 영구 저장소를 지원하는 호스팅 환경이 필요합니다.

## 장애 사례

[장애 보고서 v2](docs/장애보고서_v2.md)

## 한계

실제 결제, 회원 기능, 주문 접수는 없습니다. 브라우저에 표시되는 합계는 보여 주기용입니다. 실제 서비스에서는 서버에서 가격과 합계를 다시 계산해야 합니다.
