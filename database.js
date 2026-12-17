import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const projectDirectory = dirname(fileURLToPath(import.meta.url));
const defaultDatabasePath = resolve(projectDirectory, "data", "shop.sqlite");
const defaultSeedPath = resolve(projectDirectory, "products.json");

function isValidProduct(product) {
  return product !== null
    && typeof product === "object"
    && typeof product.id === "string"
    && typeof product.name === "string"
    && typeof product.description === "string"
    && Number.isSafeInteger(product.price)
    && product.price >= 0
    && typeof product.image === "string";
}

export function initializeSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price INTEGER NOT NULL CHECK (price >= 0),
      image TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS member (
      name VARCHAR(10) NOT NULL CHECK (length(name) <= 10),
      nickname VARCHAR(20) NOT NULL CHECK (length(nickname) <= 20),
      email VARCHAR(50) NOT NULL UNIQUE CHECK (length(email) <= 50),
      password_hash TEXT NOT NULL,
      contact VARCHAR(15) NOT NULL CHECK (length(contact) <= 15),
      address VARCHAR(200) NOT NULL CHECK (length(address) <= 200)
    )
  `);

  const memberColumns = database.prepare("PRAGMA table_info(member)").all();
  if (!memberColumns.some(({ name }) => name === "nickname")) {
    database.exec(`
      ALTER TABLE member ADD COLUMN nickname VARCHAR(20) NOT NULL DEFAULT ''
      CHECK (length(nickname) <= 20);
      UPDATE member SET nickname = substr(name, 1, 20) WHERE nickname = ''
    `);
  }
}

export function createDatabase(
  databasePath = defaultDatabasePath,
  seedPath = defaultSeedPath
) {
  if (databasePath !== ":memory:") {
    mkdirSync(dirname(databasePath), { recursive: true });
  }

  const database = new DatabaseSync(databasePath);

  try {
    initializeSchema(database);

    const productCount = database
      .prepare("SELECT COUNT(*) AS count FROM products")
      .get().count;

    if (productCount === 0) {
      const products = JSON.parse(readFileSync(seedPath, "utf8"));
      if (!Array.isArray(products) || !products.every(isValidProduct)) {
        throw new TypeError("초기 상품 데이터 형식이 올바르지 않습니다.");
      }

      const insertProduct = database.prepare(`
        INSERT INTO products (id, name, description, price, image)
        VALUES (?, ?, ?, ?, ?)
      `);

      database.exec("BEGIN");
      try {
        for (const product of products) {
          insertProduct.run(
            product.id,
            product.name,
            product.description,
            product.price,
            product.image
          );
        }
        database.exec("COMMIT");
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    }
  } catch (error) {
    database.close();
    throw error;
  }

  return {
    getProducts() {
      return database.prepare(`
        SELECT id, name, description, price, image
        FROM products
        ORDER BY id
      `).all();
    },
    getMemberForLogin(email) {
      return database.prepare(`
        SELECT password_hash AS passwordHash, nickname
        FROM member
        WHERE lower(email) = ?
      `).get(email) ?? null;
    },
    getMemberIdForRecovery(name, contact) {
      return database.prepare(`
        SELECT name, email
        FROM member
        WHERE name = ? AND contact = ?
      `).get(name, contact) ?? null;
    },
    memberEmailExists(email) {
      return Boolean(database.prepare(`
        SELECT 1
        FROM member
        WHERE lower(email) = ?
      `).get(email));
    },
    updateMemberPassword(email, passwordHash) {
      const result = database.prepare(`
        UPDATE member
        SET password_hash = ?
        WHERE lower(email) = ?
      `).run(passwordHash, email);
      return result.changes === 1;
    },
    createMember(member) {
      const result = database.prepare(`
        INSERT INTO member (name, nickname, email, password_hash, contact, address)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(email) DO NOTHING
      `).run(
        member.name,
        member.nickname,
        member.email,
        member.passwordHash,
        member.contact,
        member.address
      );
      return result.changes === 1;
    },
    close() {
      database.close();
    },
  };
}
