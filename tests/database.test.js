import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createDatabase, initializeSchema } from "../database.js";
import { createShopServer } from "../server.js";
import {
  filterProductsByCategory,
  productCategories,
} from "../product-categories.js";

test("상품 분류는 20개 상품을 빠짐없이 나누고 선택한 분류만 반환", () => {
  const products = Array.from({ length: 20 }, (_, index) => ({
    id: `P${String(index + 1).padStart(2, "0")}`,
  }));
  const categorizedIds = productCategories.flatMap(({ productIds }) => productIds);

  assert.deepEqual(productCategories.map(({ name, productIds }) => [
    name,
    productIds.length,
  ]), [
    ["주방·테이블웨어", 6],
    ["문구·데스크", 4],
    ["외출·패션소품", 4],
    ["홈·리빙", 6],
  ]);
  assert.equal(new Set(categorizedIds).size, 20);
  assert.deepEqual(
    productCategories.map(({ id }) => filterProductsByCategory(products, id).length),
    [6, 4, 4, 6]
  );
  assert.equal(filterProductsByCategory(products, null).length, 20);
  assert.throws(() => filterProductsByCategory(products, "unknown"), RangeError);
});

test("member 테이블은 길이와 이메일 중복을 제한하고 비밀번호 해시를 저장", () => {
  const database = new DatabaseSync(":memory:");

  try {
    initializeSchema(database);
    const columns = database.prepare("PRAGMA table_info(member)").all();

    assert.deepEqual(columns.map(({ name }) => name), [
      "name",
      "nickname",
      "email",
      "password_hash",
      "contact",
      "address",
    ]);
    assert.deepEqual(columns.map(({ notnull }) => notnull), [1, 1, 1, 1, 1, 1]);
    assert.equal(columns.find(({ name }) => name === "name").type, "VARCHAR(10)");
    assert.equal(columns.find(({ name }) => name === "nickname").type, "VARCHAR(20)");
    assert.equal(columns.find(({ name }) => name === "email").type, "VARCHAR(50)");
    assert.equal(columns.find(({ name }) => name === "contact").type, "VARCHAR(15)");
    assert.equal(columns.find(({ name }) => name === "address").type, "VARCHAR(200)");

    const insertMember = database.prepare(`
      INSERT INTO member (name, nickname, email, password_hash, contact, address)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertMember.run("홍길동", "길동", "member@example.com", "scrypt-hash", "01012345678", "서울시");
    assert.throws(() => insertMember.run(
      "홍길동",
      "길동",
      "member@example.com",
      "scrypt-hash",
      "01012345678",
      "서울시"
    ));
    assert.throws(() => insertMember.run(
      "홍길동".repeat(4),
      "길동",
      "other@example.com",
      "scrypt-hash",
      "01012345678",
      "서울시"
    ));
  } finally {
    database.close();
  }
});

test("기존 member 테이블에 nickname을 추가하고 이전 이름으로 채움", () => {
  const database = new DatabaseSync(":memory:");

  try {
    database.exec(`
      CREATE TABLE member (
        name VARCHAR(10) NOT NULL,
        email VARCHAR(50) NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        contact VARCHAR(15) NOT NULL,
        address VARCHAR(200) NOT NULL
      );
      INSERT INTO member (name, email, password_hash, contact, address)
      VALUES ('홍길동', 'legacy@example.com', 'scrypt-hash', '01012345678', '서울시');
    `);

    initializeSchema(database);
    assert.equal(
      database.prepare("SELECT nickname FROM member WHERE email = ?")
        .get("legacy@example.com").nickname,
      "홍길동"
    );
  } finally {
    database.close();
  }
});

test("아이디 찾기는 같은 회원 행의 이름과 연락처가 일치할 때 이메일을 반환", async () => {
  const database = createDatabase(":memory:");
  database.createMember({
    name: "홍길동",
    nickname: "길동",
    email: "member@example.com",
    passwordHash: "scrypt-hash",
    contact: "01012345678",
    address: "서울시",
  });
  database.createMember({
    name: "다른사람",
    nickname: "다른",
    email: "other@example.com",
    passwordHash: "scrypt-hash",
    contact: "01098765432",
    address: "부산시",
  });
  const server = createShopServer(database);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  try {
    const endpoint = `http://127.0.0.1:${server.address().port}/api/members/recover-id`;
    const recoverId = (name, contact) => fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, contact }),
    });

    const matchResponse = await recoverId("홍길동", "01012345678");
    assert.equal(matchResponse.status, 200);
    assert.deepEqual(await matchResponse.json(), {
      name: "홍길동",
      email: "member@example.com",
    });

    const mixedMemberValuesResponse = await recoverId("홍길동", "01098765432");
    assert.equal(mixedMemberValuesResponse.status, 404);
    assert.deepEqual(await mixedMemberValuesResponse.json(), {
      error: "일치하는 회원 정보를 찾을 수 없습니다.",
    });

    const incompleteResponse = await recoverId("홍길동", " ");
    assert.equal(incompleteResponse.status, 400);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    database.close();
  }
});

test("비밀번호 재설정 이메일을 확인하고 새 비밀번호 해시를 저장", async () => {
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  const database = createDatabase(":memory:");
  const server = createShopServer(database);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const postJson = (path, body) => fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const memberResponse = await postJson("/api/members", {
      name: "홍길동",
      nickname: "길동",
      email: "member@example.com",
      password: "old-password",
      contact: "01012345678",
      address: "서울시 종로구",
      detailAddress: "1층",
    });
    assert.equal(memberResponse.status, 201);

    const checkEmailResponse = await postJson(
      "/api/members/password-reset/check-email",
      { email: "MEMBER@example.com" }
    );
    assert.equal(checkEmailResponse.status, 200);
    assert.deepEqual(await checkEmailResponse.json(), { email: "member@example.com" });

    const unknownEmailResponse = await postJson(
      "/api/members/password-reset/check-email",
      { email: "missing@example.com" }
    );
    assert.equal(unknownEmailResponse.status, 404);

    const emptyPasswordResponse = await postJson("/api/members/password-reset", {
      email: "member@example.com",
      password: "  ",
    });
    assert.equal(emptyPasswordResponse.status, 400);

    const resetResponse = await postJson("/api/members/password-reset", {
      email: "MEMBER@example.com",
      password: "new-password",
    });
    assert.equal(resetResponse.status, 200);
    assert.deepEqual(await resetResponse.json(), { message: "비밀번호가 변경되었습니다." });

    const login = (password) => postJson("/api/login", {
      email: "member@example.com",
      password,
    });
    assert.equal((await login("old-password")).status, 401);
    const newPasswordLogin = await login("new-password");
    assert.equal(newPasswordLogin.status, 200);
    assert.deepEqual(await newPasswordLogin.json(), { nickname: "길동" });

    process.env.NODE_ENV = "production";
    const productionResetResponse = await postJson(
      "/api/members/password-reset",
      { email: "member@example.com", password: "blocked-password" }
    );
    assert.equal(productionResetResponse.status, 403);
  } finally {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    database.close();
  }
});

test("회원가입 API는 필수 정보를 검증하고 해시와 결합 주소를 저장", async () => {
  const tempDirectory = mkdtempSync(join(tmpdir(), "baram-member-test-"));
  const databasePath = join(tempDirectory, "members.sqlite");
  const database = createDatabase(databasePath);
  const server = createShopServer(database);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  try {
    const address = server.address();
    const endpoint = `http://127.0.0.1:${address.port}/api/members`;
    const emailCheckEndpoint = `${endpoint}/check-email`;
    const checkEmail = (email) => fetch(emailCheckEndpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const availableEmailResponse = await checkEmail("member@example.com");
    assert.equal(availableEmailResponse.status, 200);
    assert.deepEqual(await availableEmailResponse.json(), { available: true });

    const invalidEmailResponse = await checkEmail("invalid-email");
    assert.equal(invalidEmailResponse.status, 400);
    assert.equal(
      (await invalidEmailResponse.json()).error,
      "이메일 주소를 확인해 주세요."
    );

    const incompleteResponse = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "홍길동",
        email: "member@example.com",
        password: "example-password",
        contact: "01012345678",
        address: "서울시 종로구",
      }),
    });
    assert.equal(incompleteResponse.status, 400);
    assert.equal((await incompleteResponse.json()).error, "모든 정보를 채워야 합니다.");

    const member = {
      name: "홍길동",
      nickname: "길동이",
      email: "member@example.com",
      password: "example-password",
      contact: "01012345678",
      address: "서울시 종로구",
      detailAddress: "1층 101호",
    };
    const registerMember = () => fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(member),
    });
    const createdResponse = await registerMember();
    assert.equal(createdResponse.status, 201);
    assert.equal((await createdResponse.json()).message, "회원가입이 완료되었습니다.");
    const takenEmailResponse = await checkEmail("MEMBER@example.com");
    assert.deepEqual(await takenEmailResponse.json(), { available: false });

    const duplicateResponse = await registerMember();
    assert.equal(duplicateResponse.status, 409);

    const loginEndpoint = `http://127.0.0.1:${address.port}/api/login`;
    const login = (email, password) => fetch(loginEndpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const validLogin = await login("MEMBER@example.com", member.password);
    assert.equal(validLogin.status, 200);
    assert.deepEqual(await validLogin.json(), { nickname: member.nickname });

    const invalidPasswordLogin = await login(member.email, "wrong-password");
    assert.equal(invalidPasswordLogin.status, 401);
    assert.equal((await invalidPasswordLogin.json()).error, "아이디. 비밀번호가 다릅니다");

    const unknownMemberLogin = await login("missing@example.com", member.password);
    assert.equal(unknownMemberLogin.status, 401);
    assert.equal((await unknownMemberLogin.json()).error, "아이디. 비밀번호가 다릅니다");

    const storedDatabase = new DatabaseSync(databasePath);
    try {
      const storedMember = storedDatabase.prepare(`
        SELECT name, nickname, email, password_hash, contact, address
        FROM member
        WHERE email = ?
      `).get(member.email);
      assert.equal(storedMember.name, member.name);
      assert.equal(storedMember.nickname, member.nickname);
      assert.equal(storedMember.email, member.email);
      assert.equal(storedMember.contact, member.contact);
      assert.equal(storedMember.address, "서울시 종로구 1층 101호");
      assert.match(storedMember.password_hash, /^scrypt\$/);
      assert.notEqual(storedMember.password_hash, member.password);
    } finally {
      storedDatabase.close();
    }
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    database.close();
    rmSync(tempDirectory, { recursive: true, force: true });
  }
});

test("SQLite 상품 데이터를 API로 제공하고 정적 페이지를 안전하게 제공", async () => {
  const database = createDatabase(":memory:");
  const server = createShopServer(database);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  try {
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const productsResponse = await fetch(`${baseUrl}/api/products`);
    const products = await productsResponse.json();

    assert.equal(productsResponse.status, 200);
    assert.deepEqual(products.map(({ id }) => id), ["P01", "P02", "P03"]);
    assert.ok(products.every(({ description }) =>
      description.split(/\r?\n/).length >= 3
    ));
    assert.match(products[0].description, /둥근 손잡이/);

    const pageResponse = await fetch(baseUrl);
    assert.equal(pageResponse.status, 200);
    const pageHtml = await pageResponse.text();
    assert.match(pageHtml, /바람상점/);
    assert.match(pageHtml, /id="member-welcome"/);
    assert.match(pageHtml, /id="logout-button" type="button" hidden>로그아웃/);
    assert.match(pageHtml, /id="cart-section" aria-labelledby="cart-title" hidden/);
    const styleSheet = await (await fetch(`${baseUrl}/style.css`)).text();
    assert.match(styleSheet, /\.member-controls\s+\[hidden\]\s*\{\s*display:\s*none;/);
    const appScript = await (await fetch(`${baseUrl}/app.js`)).text();
    assert.match(appScript, /님 환영합니다/);
    assert.match(appScript, /sessionStorage\.removeItem\("baram-member-nickname"\)/);
    assert.match(appScript, /cartSection\.hidden = !isLoggedIn/);
    assert.match(appScript, /if \(isLoggedIn\)/);
    assert.match(appScript, /filterProductsByCategory/);
    assert.match(appScript, /renderCategoryFilters/);
    assert.match(appScript, /selectedCategory === null\s*\?\s*\[\]/);
    assert.equal((await fetch(`${baseUrl}/product-categories.js`)).status, 200);
    for (const imageName of [
      "glass.svg",
      "tray.svg",
      "candle.svg",
      "coaster.svg",
      "vase.svg",
      "keyring.svg",
      "handkerchief.svg",
      "plate.svg",
      "teaspoon.svg",
      "planter.svg",
      "pouch.svg",
      "lamp.svg",
      "cushion.svg",
      "bookmark.svg",
      "soap-dish.svg",
      "room-spray.svg",
      "pen-holder.svg",
    ]) {
      const imageResponse = await fetch(`${baseUrl}/images/${imageName}`);
      assert.equal(imageResponse.status, 200, imageName);
      assert.match(imageResponse.headers.get("content-type"), /^image\/svg\+xml/);
      assert.match(await imageResponse.text(), /<svg\b/);
    }

    assert.match(pageHtml, /id="category-filters" aria-label="상품 분류"/);
    assert.ok(
      pageHtml.indexOf('id="search"')
      < pageHtml.indexOf('id="category-filters"')
      && pageHtml.indexOf('id="category-filters"')
      < pageHtml.indexOf('id="message"')
    );
    assert.equal((pageHtml.match(/class="banner-slide(?: is-active)?"/g) ?? []).length, 3);
    assert.match(pageHtml, /images\/mug\.png/);

    const loginResponse = await fetch(`${baseUrl}/login.html`);
    assert.equal(loginResponse.status, 200);
    const loginHtml = await loginResponse.text();
    assert.ok(loginHtml.indexOf("회원가입") < loginHtml.indexOf("아이디/비밀번호 찾기"));
    assert.match(loginHtml, /href="\.\/signup\.html">회원가입<\/a>/);
    assert.match(loginHtml, /href="\.\/recovery\.html">아이디\/비밀번호 찾기<\/a>/);
    assert.match(loginHtml, /id="login-submit" type="button">로그인/);
    assert.match(loginHtml, /src="\.\/login\.js"/);
    const loginScript = await (await fetch(`${baseUrl}/login.js`)).text();
    assert.match(loginScript, /sessionStorage\.setItem\("baram-member-nickname"/);

    const signupResponse = await fetch(`${baseUrl}/signup.html`);
    assert.equal(signupResponse.status, 200);
    const signupHtml = await signupResponse.text();
    assert.match(signupHtml, /id="signup-title">회원가입/);
    assert.match(signupHtml, /id="signup-nickname"/);
    assert.match(signupHtml, /id="check-email-button" type="button">중복 확인/);
    assert.match(signupHtml, /id="signup-phone"/);
    assert.match(signupHtml, /인증번호 받기/);
    assert.match(signupHtml, /실제 인증번호는 발송되지 않습니다/);
    assert.match(signupHtml, /id="signup-address"/);
    assert.match(signupHtml, /id="signup-detail-address"/);
    assert.match(signupHtml, /id="signup-submit" type="button">회원가입/);
    assert.match(signupHtml, /id="open-address-search" type="button">주소 찾기/);
    assert.match(signupHtml, /postcode\.v2\.js/);
    assert.doesNotMatch(signupHtml, /주소 찾기를 눌러 도로명 주소나 건물명을 검색하세요/);
    assert.equal((await fetch(`${baseUrl}/signup.js`)).status, 200);
    const signupScript = await (await fetch(`${baseUrl}/signup.js`)).text();
    assert.match(signupScript, /모든 정보를 채워야 합니다/);
    assert.match(signupScript, /이메일 중복 확인을 해주세요/);
    assert.ok(
      signupHtml.indexOf('id="signup-email"')
      < signupHtml.indexOf('id="signup-password"')
      && signupHtml.indexOf('id="signup-password"')
      < signupHtml.indexOf('id="signup-phone"')
      && signupHtml.indexOf('id="signup-phone"')
      < signupHtml.indexOf('id="signup-address"')
    );

    const recoveryResponse = await fetch(`${baseUrl}/recovery.html`);
    assert.equal(recoveryResponse.status, 200);
    const recoveryHtml = await recoveryResponse.text();
    assert.match(recoveryHtml, /아이디 찾기/);
    assert.match(recoveryHtml, /id="recovery-result" role="status"/);
    assert.ok(
      recoveryHtml.indexOf('id="recovery-toggle" type="button">비밀번호 찾기')
      < recoveryHtml.indexOf('href="./login.html">로그인으로 돌아가기')
    );
    assert.doesNotMatch(recoveryHtml, /class="login-home-link"/);
    assert.equal((await fetch(`${baseUrl}/account-recovery.js`)).status, 200);

    const passwordResetResponse = await fetch(`${baseUrl}/password-reset.html`);
    assert.equal(passwordResetResponse.status, 200);
    const passwordResetHtml = await passwordResetResponse.text();
    assert.match(passwordResetHtml, /id="reset-password-confirm"/);
    assert.match(passwordResetHtml, /id="reset-submit" type="button">비밀번호 변경/);
    assert.equal((await fetch(`${baseUrl}/password-reset.js`)).status, 200);
    const passwordResetScript = await (await fetch(`${baseUrl}/password-reset.js`)).text();
    assert.match(passwordResetScript, /로그인 하러가기/);
    assert.match(passwordResetScript, /window\.location\.assign\("\.\/login\.html"\)/);

    const databaseResponse = await fetch(`${baseUrl}/data/shop.sqlite`);
    assert.equal(databaseResponse.status, 404);

    const methodResponse = await fetch(`${baseUrl}/api/products`, { method: "POST" });
    assert.equal(methodResponse.status, 405);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    database.close();
  }
});
