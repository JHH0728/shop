import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { createDatabase } from "./database.js";

const projectDirectory = dirname(fileURLToPath(import.meta.url));
const scrypt = promisify(scryptCallback);
const maxRequestBodySize = 16 * 1024;
const sessionCookieName = "baram-session";
const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const staticFiles = new Map([
  ["/", "index.html"],
  ["/index.html", "index.html"],
  ["/cart.html", "cart.html"],
  ["/login.html", "login.html"],
  ["/login.js", "login.js"],
  ["/signup.html", "signup.html"],
  ["/signup.js", "signup.js"],
  ["/recovery.html", "recovery.html"],
  ["/account-recovery.js", "account-recovery.js"],
  ["/password-reset.html", "password-reset.html"],
  ["/password-reset.js", "password-reset.js"],
  ["/app.js", "app.js"],
  ["/cart-page.js", "cart-page.js"],
  ["/cart.js", "cart.js"],
  ["/search.js", "search.js"],
  ["/product-categories.js", "product-categories.js"],
  ["/storage.js", "storage.js"],
  ["/style.css", "style.css"],
]);
const contentTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
]);

function sendText(response, statusCode, message) {
  response.writeHead(statusCode, {
    "content-type": "text/plain; charset=utf-8",
    "x-content-type-options": "nosniff",
  });
  response.end(message);
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

class RequestError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function getCookieValue(request, name) {
  const cookie = request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return cookie?.slice(name.length + 1) ?? null;
}

function getSessionEmail(request, sessions) {
  const token = getCookieValue(request, sessionCookieName);
  if (!token) {
    return null;
  }

  const session = sessions.get(token);
  if (!session) {
    return null;
  }
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }

  return session.email;
}

function sessionCookie(token, maxAge) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${sessionCookieName}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function clearSession(request, response, sessions) {
  const token = getCookieValue(request, sessionCookieName);
  if (token) {
    sessions.delete(token);
  }
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader(
    "set-cookie",
    `${sessionCookieName}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`
  );
}

function readJsonBody(request) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;

    request.on("data", (chunk) => {
      if (tooLarge) {
        return;
      }

      size += chunk.length;
      if (size > maxRequestBodySize) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });

    request.on("end", () => {
      if (tooLarge) {
        rejectBody(new RequestError(413, "회원 정보 요청이 너무 큽니다."));
        return;
      }

      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        rejectBody(new RequestError(400, "회원 정보 형식이 올바르지 않습니다."));
      }
    });

    request.on("error", rejectBody);
  });
}

function validateMember(payload) {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    throw new RequestError(400, "회원 정보 형식이 올바르지 않습니다.");
  }

  const fields = [
    payload.name,
    payload.nickname,
    payload.email,
    payload.password,
    payload.contact,
    payload.address,
    payload.detailAddress,
  ];
  if (fields.some((value) => typeof value !== "string" || value.trim() === "")) {
    throw new RequestError(400, "모든 정보를 채워야 합니다.");
  }

  const contactSuffix = payload.contact.trim();
  if (!/^\d{8}$/.test(contactSuffix)) {
    throw new RequestError(400, "연락처는 010 뒤 8자리 숫자로 입력해 주세요.");
  }

  const member = {
    name: payload.name.trim(),
    nickname: normalizeNickname(payload.nickname),
    email: normalizeEmail(payload.email),
    password: payload.password,
    contact: `010${contactSuffix}`,
    address: `${payload.address.trim()} ${payload.detailAddress.trim()}`,
  };
  const length = (value) => Array.from(value).length;

  if (length(member.name) > 10
    || length(member.nickname) > 20
    || length(member.email) > 50
    || length(member.password) > 50
    || length(member.contact) > 15
    || length(member.address) > 200) {
    throw new RequestError(400, "입력값의 글자 수 제한을 확인해 주세요.");
  }
  return member;
}

function normalizeEmail(value) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new RequestError(400, "이메일 주소를 확인해 주세요.");
  }

  const email = value.trim().toLowerCase();
  if (Array.from(email).length > 50 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new RequestError(400, "이메일 주소를 확인해 주세요.");
  }

  return email;
}

function normalizeNickname(value) {
  if (typeof value !== "string" || value.trim() === ""
    || Array.from(value.trim()).length > 20) {
    throw new RequestError(400, "닉네임을 20자 이내로 입력해 주세요.");
  }

  return value.trim();
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const derivedKey = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("base64url")}$${Buffer.from(derivedKey).toString("base64url")}`;
}

async function verifyPassword(password, passwordHash) {
  const match = /^scrypt\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/.exec(passwordHash ?? "");
  let salt = Buffer.alloc(16);
  let expectedKey = Buffer.alloc(64);
  let validHash = false;

  if (match) {
    const decodedSalt = Buffer.from(match[1], "base64url");
    const decodedKey = Buffer.from(match[2], "base64url");
    if (decodedSalt.length === 16 && decodedKey.length === 64) {
      salt = decodedSalt;
      expectedKey = decodedKey;
      validHash = true;
    }
  }

  const actualKey = Buffer.from(await scrypt(password, salt, 64));
  return validHash && timingSafeEqual(actualKey, expectedKey);
}

async function createMember(request, response, database) {
  const contentType = request.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    sendJson(response, 415, { error: "JSON 형식으로 회원 정보를 보내야 합니다." });
    return;
  }

  try {
    const member = validateMember(await readJsonBody(request));
    if (database.memberEmailExists(member.email)) {
      sendJson(response, 409, { error: "이미 가입된 이메일입니다." });
      return;
    }
    if (database.memberNicknameExists(member.nickname)) {
      sendJson(response, 409, { error: "이미 사용중인 닉네임입니다." });
      return;
    }

    const passwordHash = await hashPassword(member.password);
    const created = database.createMember({
      ...member,
      passwordHash,
    });

    if (!created) {
      const error = database.memberEmailExists(member.email)
        ? "이미 가입된 이메일입니다."
        : "이미 사용중인 닉네임입니다.";
      sendJson(response, 409, { error });
      return;
    }

    sendJson(response, 201, { message: "회원가입이 완료되었습니다." });
  } catch (error) {
    if (error instanceof RequestError) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }

    console.error("회원가입 정보를 저장하지 못했습니다.", error);
    sendJson(response, 500, { error: "회원가입을 처리하지 못했습니다. 다시 시도해 주세요." });
  }
}

async function checkMemberEmail(request, response, database) {
  const contentType = request.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    sendJson(response, 415, { error: "JSON 형식으로 이메일을 보내야 합니다." });
    return;
  }

  try {
    const payload = await readJsonBody(request);
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      throw new RequestError(400, "이메일 정보 형식이 올바르지 않습니다.");
    }

    const email = normalizeEmail(payload.email);
    sendJson(response, 200, { available: !database.memberEmailExists(email) });
  } catch (error) {
    if (error instanceof RequestError) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }

    console.error("이메일 중복 여부를 확인하지 못했습니다.", error);
    sendJson(response, 500, { error: "이메일 중복 확인을 처리하지 못했습니다." });
  }
}

async function checkMemberNickname(request, response, database) {
  const contentType = request.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    sendJson(response, 415, { error: "JSON 형식으로 닉네임을 보내야 합니다." });
    return;
  }

  try {
    const payload = await readJsonBody(request);
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      throw new RequestError(400, "닉네임 정보 형식이 올바르지 않습니다.");
    }

    const nickname = normalizeNickname(payload.nickname);
    sendJson(response, 200, {
      available: !database.memberNicknameExists(nickname),
    });
  } catch (error) {
    if (error instanceof RequestError) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }

    console.error("닉네임 중복 여부를 확인하지 못했습니다.", error);
    sendJson(response, 500, { error: "닉네임 중복 확인을 처리하지 못했습니다." });
  }
}

async function recoverMemberId(request, response, database) {
  const contentType = request.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    sendJson(response, 415, { error: "JSON 형식으로 이름과 연락처를 보내야 합니다." });
    return;
  }

  try {
    const payload = await readJsonBody(request);
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)
      || typeof payload.name !== "string" || typeof payload.contact !== "string") {
      throw new RequestError(400, "이름과 연락처를 입력해 주세요.");
    }

    const name = payload.name.trim();
    const contact = payload.contact.trim();
    if (!name || !contact) {
      throw new RequestError(400, "이름과 연락처를 입력해 주세요.");
    }
    if (Array.from(name).length > 10 || Array.from(contact).length > 15) {
      throw new RequestError(400, "이름과 연락처를 확인해 주세요.");
    }

    const member = database.getMemberIdForRecovery(name, contact);
    if (!member) {
      sendJson(response, 404, { error: "일치하는 회원 정보를 찾을 수 없습니다." });
      return;
    }

    sendJson(response, 200, member);
  } catch (error) {
    if (error instanceof RequestError) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }

    console.error("아이디 찾기 정보를 조회하지 못했습니다.", error);
    sendJson(response, 500, { error: "아이디 찾기를 처리하지 못했습니다. 다시 시도해 주세요." });
  }
}

function allowLocalPasswordReset(request, response) {
  const remoteAddress = request.socket.remoteAddress;
  const isLoopback = remoteAddress === "127.0.0.1"
    || remoteAddress === "::1"
    || remoteAddress === "::ffff:127.0.0.1";

  if (process.env.NODE_ENV === "production" || !isLoopback) {
    sendJson(response, 403, {
      error: "비밀번호 재설정은 로컬 개발 환경에서만 사용할 수 있습니다.",
    });
    return false;
  }

  return true;
}

async function checkPasswordResetEmail(request, response, database) {
  if (!allowLocalPasswordReset(request, response)) {
    return;
  }

  const contentType = request.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    sendJson(response, 415, { error: "JSON 형식으로 이메일을 보내야 합니다." });
    return;
  }

  try {
    const payload = await readJsonBody(request);
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      throw new RequestError(400, "이메일 정보 형식이 올바르지 않습니다.");
    }

    const email = normalizeEmail(payload.email);
    if (!database.memberEmailExists(email)) {
      sendJson(response, 404, { error: "가입된 이메일을 찾을 수 없습니다." });
      return;
    }

    sendJson(response, 200, { email });
  } catch (error) {
    if (error instanceof RequestError) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }

    console.error("비밀번호 재설정 이메일을 확인하지 못했습니다.", error);
    sendJson(response, 500, { error: "이메일 확인을 처리하지 못했습니다. 다시 시도해 주세요." });
  }
}

async function resetMemberPassword(request, response, database) {
  if (!allowLocalPasswordReset(request, response)) {
    return;
  }

  const contentType = request.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    sendJson(response, 415, { error: "JSON 형식으로 비밀번호 정보를 보내야 합니다." });
    return;
  }

  try {
    const payload = await readJsonBody(request);
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)
      || typeof payload.password !== "string" || payload.password.trim() === "") {
      throw new RequestError(400, "새 비밀번호를 입력해 주세요.");
    }

    const email = normalizeEmail(payload.email);
    if (Array.from(payload.password).length > 50) {
      throw new RequestError(400, "비밀번호는 50자 이내로 입력해 주세요.");
    }

    const passwordHash = await hashPassword(payload.password);
    if (!database.updateMemberPassword(email, passwordHash)) {
      sendJson(response, 404, { error: "가입된 이메일을 찾을 수 없습니다." });
      return;
    }

    sendJson(response, 200, { message: "비밀번호가 변경되었습니다." });
  } catch (error) {
    if (error instanceof RequestError) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }

    console.error("비밀번호를 변경하지 못했습니다.", error);
    sendJson(response, 500, { error: "비밀번호 변경을 처리하지 못했습니다. 다시 시도해 주세요." });
  }
}

async function loginMember(request, response, database, sessions) {
  const contentType = request.headers["content-type"] ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    sendJson(response, 415, { error: "JSON 형식으로 로그인 정보를 보내야 합니다." });
    return;
  }

  try {
    const payload = await readJsonBody(request);
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)
      || typeof payload.password !== "string" || payload.password.trim() === "") {
      throw new RequestError(400, "이메일과 비밀번호를 입력해 주세요.");
    }

    const email = normalizeEmail(payload.email);
    if (Array.from(payload.password).length > 50) {
      throw new RequestError(401, "아이디. 비밀번호가 다릅니다");
    }

    const member = database.getMemberForLogin(email);
    const passwordMatches = await verifyPassword(payload.password, member?.passwordHash);
    if (!member || !passwordMatches) {
      sendJson(response, 401, { error: "아이디. 비밀번호가 다릅니다" });
      return;
    }

    const previousToken = getCookieValue(request, sessionCookieName);
    if (previousToken) {
      sessions.delete(previousToken);
    }

    const token = randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + sessionLifetimeMs;
    sessions.set(token, { email: member.email, expiresAt });
    response.setHeader("set-cookie", sessionCookie(token, sessionLifetimeMs / 1000));
    sendJson(response, 200, { nickname: member.nickname });
  } catch (error) {
    if (error instanceof RequestError) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }

    console.error("로그인을 확인하지 못했습니다.", error);
    sendJson(response, 500, { error: "로그인을 처리하지 못했습니다. 다시 시도해 주세요." });
  }
}

async function handleBagRequest(request, response, database, sessions, pathname) {
  const email = getSessionEmail(request, sessions);
  if (!email) {
    sendJson(response, 401, { error: "장바구니를 이용하려면 로그인해 주세요." });
    return;
  }

  try {
    if (request.method === "GET" && pathname === "/api/bag") {
      sendJson(response, 200, { items: database.getBag(email) });
      return;
    }

    if ((request.method === "POST" || request.method === "PUT")
      && pathname === "/api/bag/items") {
      const contentType = request.headers["content-type"] ?? "";
      if (!contentType.toLowerCase().startsWith("application/json")) {
        throw new RequestError(415, "JSON 형식으로 장바구니 정보를 보내야 합니다.");
      }

      const payload = await readJsonBody(request);
      if (payload === null || typeof payload !== "object" || Array.isArray(payload)
        || typeof payload.productId !== "string"
        || !Number.isInteger(payload.quantity)) {
        throw new RequestError(400, "장바구니 상품 정보 형식이 올바르지 않습니다.");
      }

      if (request.method === "POST") {
        database.addBagItem(email, payload.productId, payload.quantity);
      } else {
        database.setBagItemQuantity(email, payload.productId, payload.quantity);
      }
      sendJson(response, 200, { items: database.getBag(email) });
      return;
    }

    const itemPath = /^\/api\/bag\/items\/([^/]+)$/.exec(pathname);
    if (request.method === "DELETE" && itemPath) {
      let productId;
      try {
        productId = decodeURIComponent(itemPath[1]);
      } catch {
        throw new RequestError(400, "상품 정보 형식이 올바르지 않습니다.");
      }

      database.removeBagItem(email, productId);
      sendJson(response, 200, { items: database.getBag(email) });
      return;
    }

    response.setHeader("allow", "GET, POST, PUT, DELETE");
    sendJson(response, 405, { error: "Method Not Allowed" });
  } catch (error) {
    if (error instanceof RequestError) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }
    if (error instanceof RangeError) {
      sendJson(response, 400, { error: error.message });
      return;
    }
    if (error instanceof Error && error.message.startsWith("상품을 찾을 수 없습니다:")) {
      sendJson(response, 404, { error: error.message });
      return;
    }

    console.error("장바구니를 처리하지 못했습니다.", error);
    sendJson(response, 500, { error: "장바구니를 처리하지 못했습니다. 다시 시도해 주세요." });
  }
}

export function createShopServer(database = createDatabase()) {
  const sessions = new Map();
  return createServer(async (request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    if (pathname === "/api/login" && request.method === "POST") {
      await loginMember(request, response, database, sessions);
      return;
    }

    if (pathname === "/api/logout" && request.method === "POST") {
      clearSession(request, response, sessions);
      sendJson(response, 200, { message: "로그아웃되었습니다." });
      return;
    }

    if (pathname === "/api/session" && request.method === "GET") {
      try {
        const email = getSessionEmail(request, sessions);
        const member = email ? database.getMemberSession(email) : null;
        if (!member) {
          sendJson(response, 401, { error: "로그인이 필요합니다." });
          return;
        }
        sendJson(response, 200, member);
      } catch (error) {
        console.error("로그인 정보를 확인하지 못했습니다.", error);
        sendJson(response, 500, { error: "로그인 정보를 확인하지 못했습니다." });
      }
      return;
    }

    if (pathname === "/api/bag"
      || pathname === "/api/bag/items"
      || pathname.startsWith("/api/bag/items/")) {
      await handleBagRequest(request, response, database, sessions, pathname);
      return;
    }

    if (pathname === "/api/members/check-email" && request.method === "POST") {
      await checkMemberEmail(request, response, database);
      return;
    }

    if (pathname === "/api/members/check-nickname" && request.method === "POST") {
      await checkMemberNickname(request, response, database);
      return;
    }

    if (pathname === "/api/members/recover-id" && request.method === "POST") {
      await recoverMemberId(request, response, database);
      return;
    }

    if (pathname === "/api/members/password-reset/check-email" && request.method === "POST") {
      await checkPasswordResetEmail(request, response, database);
      return;
    }

    if (pathname === "/api/members/password-reset" && request.method === "POST") {
      await resetMemberPassword(request, response, database);
      return;
    }

    if (pathname === "/api/members" && request.method === "POST") {
      await createMember(request, response, database);
      return;
    }

    if (request.method !== "GET") {
      response.setHeader("allow", "GET");
      sendText(response, 405, "Method Not Allowed");
      return;
    }

    if (pathname === "/api/products") {
      try {
        const products = JSON.stringify(database.getProducts());
        response.writeHead(200, {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        });
        response.end(products);
      } catch (error) {
        console.error("SQLite 상품 데이터를 조회하지 못했습니다.", error);
        sendText(response, 500, "Internal Server Error");
      }
      return;
    }

    let relativePath = staticFiles.get(pathname);
    if (!relativePath && /^\/images\/[a-zA-Z0-9_-]+\.(?:png|svg)$/.test(pathname)) {
      relativePath = pathname.slice(1);
    }
    if (!relativePath) {
      sendText(response, 404, "Not Found");
      return;
    }

    try {
      const filePath = resolve(projectDirectory, relativePath);
      const content = await readFile(filePath);
      const extension = filePath.slice(filePath.lastIndexOf("."));
      response.writeHead(200, {
        "content-type": contentTypes.get(extension) ?? "application/octet-stream",
        "x-content-type-options": "nosniff",
      });
      response.end(content);
    } catch (error) {
      console.error(`정적 파일을 읽지 못했습니다: ${relativePath}`, error);
      sendText(response, 500, "Internal Server Error");
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const database = createDatabase();
  const server = createShopServer(database);
  const port = Number(process.env.PORT ?? 8080);

  server.on("error", (error) => {
    console.error("쇼핑몰 서버를 실행하지 못했습니다.", error);
    database.close();
    process.exitCode = 1;
  });

  server.listen(port, "127.0.0.1", () => {
    console.log(`바람상점이 http://127.0.0.1:${port} 에서 실행 중입니다.`);
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      server.close(() => database.close());
    });
  }
}
