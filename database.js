import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { isValidQuantity } from "./cart.js";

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
  database.exec("PRAGMA foreign_keys = ON");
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
    );

    CREATE TABLE IF NOT EXISTS bag (
      email VARCHAR(50) NOT NULL CHECK (length(email) <= 50),
      product VARCHAR(10) NOT NULL CHECK (length(product) <= 10),
      count INTEGER NOT NULL CHECK (count BETWEEN 1 AND 99),
      PRIMARY KEY (email, product),
      FOREIGN KEY (email) REFERENCES member(email) ON DELETE CASCADE
    )
  `);

  database.exec(`
    UPDATE products
    SET image = substr(image, 1, length(image) - 4) || '.png'
    WHERE image GLOB 'images/*.svg'
  `);

  const memberColumns = database.prepare("PRAGMA table_info(member)").all();
  if (!memberColumns.some(({ name }) => name === "nickname")) {
    database.exec(`
      ALTER TABLE member ADD COLUMN nickname VARCHAR(20) NOT NULL DEFAULT ''
      CHECK (length(nickname) <= 20);
      UPDATE member SET nickname = substr(name, 1, 20) WHERE nickname = ''
    `);
  }

  database.exec(`
    CREATE TRIGGER IF NOT EXISTS member_nickname_unique_insert
    BEFORE INSERT ON member
    WHEN EXISTS (
      SELECT 1 FROM member WHERE nickname = NEW.nickname
    )
    BEGIN
      SELECT RAISE(ABORT, 'duplicate nickname');
    END;

    CREATE TRIGGER IF NOT EXISTS member_nickname_unique_update
    BEFORE UPDATE OF nickname ON member
    WHEN EXISTS (
      SELECT 1 FROM member
      WHERE nickname = NEW.nickname AND rowid != OLD.rowid
    )
    BEGIN
      SELECT RAISE(ABORT, 'duplicate nickname');
    END;
  `);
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
    getBag(email) {
      return database.prepare(`
        SELECT products.id, products.name, products.price,
          products.image, bag.count AS quantity
        FROM bag
        JOIN products ON products.name = bag.product
        WHERE bag.email = ?
        ORDER BY products.id
      `).all(email);
    },
    addBagItem(email, productId, quantity) {
      if (!isValidQuantity(quantity)) {
        throw new RangeError(`허용되지 않는 수량: ${quantity}`);
      }

      const product = database.prepare(`
        SELECT name FROM products WHERE id = ?
      `).get(productId);
      if (!product) {
        throw new Error(`상품을 찾을 수 없습니다: ${productId}`);
      }
      if (Array.from(product.name).length > 10) {
        throw new RangeError("상품명은 10자 이내여야 장바구니에 담을 수 있습니다.");
      }

      const existing = database.prepare(`
        SELECT count FROM bag WHERE email = ? AND product = ?
      `).get(email, product.name);
      if (existing && !isValidQuantity(existing.count + quantity)) {
        throw new RangeError(`허용되지 않는 수량: ${existing.count + quantity}`);
      }

      database.prepare(`
        INSERT INTO bag (email, product, count)
        VALUES (?, ?, ?)
        ON CONFLICT(email, product)
        DO UPDATE SET count = bag.count + excluded.count
      `).run(email, product.name, quantity);
    },
    setBagItemQuantity(email, productId, quantity) {
      if (!isValidQuantity(quantity)) {
        throw new RangeError(`허용되지 않는 수량: ${quantity}`);
      }

      const product = database.prepare(`
        SELECT name FROM products WHERE id = ?
      `).get(productId);
      if (!product) {
        throw new Error(`상품을 찾을 수 없습니다: ${productId}`);
      }
      if (Array.from(product.name).length > 10) {
        throw new RangeError("상품명은 10자 이내여야 장바구니에 담을 수 있습니다.");
      }

      database.prepare(`
        INSERT INTO bag (email, product, count)
        VALUES (?, ?, ?)
        ON CONFLICT(email, product)
        DO UPDATE SET count = excluded.count
      `).run(email, product.name, quantity);
    },
    removeBagItem(email, productId) {
      const product = database.prepare(`
        SELECT name FROM products WHERE id = ?
      `).get(productId);
      if (!product) {
        throw new Error(`상품을 찾을 수 없습니다: ${productId}`);
      }

      database.prepare(`
        DELETE FROM bag WHERE email = ? AND product = ?
      `).run(email, product.name);
    },
    getMemberForLogin(email) {
      return database.prepare(`
        SELECT password_hash AS passwordHash, nickname, email
        FROM member
        WHERE lower(email) = ?
      `).get(email) ?? null;
    },
    getMemberSession(email) {
      return database.prepare(`
        SELECT email, nickname
        FROM member
        WHERE email = ?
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
    memberNicknameExists(nickname) {
      return Boolean(database.prepare(`
        SELECT 1
        FROM member
        WHERE nickname = ?
      `).get(nickname));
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
      if (this.memberEmailExists(member.email)) {
        return false;
      }
      if (this.memberNicknameExists(member.nickname)) {
        return false;
      }

      try {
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
      } catch (error) {
        if (error instanceof Error && error.message.includes("duplicate nickname")) {
          return false;
        }
        throw error;
      }
    },
    close() {
      database.close();
    },
  };
}
