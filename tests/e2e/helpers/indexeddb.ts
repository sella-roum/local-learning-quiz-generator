import type { Page } from "@playwright/test";

export const DB_NAME = "QuizDatabase";

async function waitForAppIndexedDbReady(page: Page): Promise<void> {
  await page.getByRole("main").waitFor({ state: "visible" });

  await page.waitForFunction(async (dbName) => {
    const databases = await indexedDB.databases();
    return databases.some(
      (database) => database.name === dbName && (database.version ?? 0) > 0
    );
  }, DB_NAME);
}

export async function clearAppIndexedDb(page: Page): Promise<void> {
  await waitForAppIndexedDbReady(page);

  await page.evaluate((dbName) => {
    return new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onupgradeneeded = () => {
        request.transaction?.abort();
        reject(
          new Error("QuizDatabase was not initialized by the application")
        );
      };
      request.onsuccess = () => {
        const db = request.result;
        const storeNames = Array.from(db.objectStoreNames);
        if (storeNames.length === 0) {
          db.close();
          reject(
            new Error("QuizDatabase was not initialized by the application")
          );
          return;
        }
        let completed = 0;
        for (const storeName of storeNames) {
          const tx = db.transaction(storeName, "readwrite");
          tx.objectStore(storeName).clear();
          tx.oncomplete = () => {
            completed++;
            if (completed === storeNames.length) {
              db.close();
              resolve();
            }
          };
          tx.onerror = () =>
            reject(new Error(`Failed to clear store: ${storeName}`));
        }
      };
      request.onerror = () => reject(new Error("Failed to open database"));
    });
  }, DB_NAME);
}

export async function seedSession(
  page: Page,
  session: Record<string, unknown>
): Promise<void> {
  await page.evaluate(({ dbName, data }) => {
    function ensure(db: IDBDatabase): void {
      if (!db.objectStoreNames.contains("files")) {
        db.createObjectStore("files", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("quizzes")) {
        db.createObjectStore("quizzes", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("results")) {
        db.createObjectStore("results", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("sessions")) {
        db.createObjectStore("sessions", { keyPath: "id" });
      }
    }
    return new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onupgradeneeded = () => {
        ensure(request.result);
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("sessions", "readwrite");
        const store = tx.objectStore("sessions");
        store.add(data);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      request.onerror = () => reject(request.error);
    });
  }, { dbName: DB_NAME, data: session });
}

export async function seedQuizzes(
  page: Page,
  quizzes: Array<Record<string, unknown>>
): Promise<void> {
  await page.evaluate(({ dbName, data }) => {
    function ensure(db: IDBDatabase): void {
      if (!db.objectStoreNames.contains("files")) {
        db.createObjectStore("files", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("quizzes")) {
        db.createObjectStore("quizzes", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("results")) {
        db.createObjectStore("results", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("sessions")) {
        db.createObjectStore("sessions", { keyPath: "id" });
      }
    }
    return new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onupgradeneeded = () => {
        ensure(request.result);
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("quizzes", "readwrite");
        const store = tx.objectStore("quizzes");
        for (const quiz of data) {
          store.add(quiz);
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      request.onerror = () => reject(request.error);
    });
  }, { dbName: DB_NAME, data: quizzes });
}

export async function countResults(page: Page): Promise<number> {
  return page.evaluate((dbName) => {
    return new Promise<number>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("results")) {
          db.createObjectStore("results", { keyPath: "id", autoIncrement: true });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("results", "readonly");
        const countRequest = tx.objectStore("results").count();
        countRequest.onsuccess = () => {
          db.close();
          resolve(countRequest.result);
        };
        countRequest.onerror = () => {
          db.close();
          reject(countRequest.error);
        };
      };
      request.onerror = () => reject(request.error);
    });
  }, DB_NAME);
}

export async function clearQuizzes(page: Page): Promise<void> {
  await page.evaluate((dbName) => {
    function ensure(db: IDBDatabase): void {
      if (!db.objectStoreNames.contains("files")) {
        db.createObjectStore("files", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("quizzes")) {
        db.createObjectStore("quizzes", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("results")) {
        db.createObjectStore("results", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("sessions")) {
        db.createObjectStore("sessions", { keyPath: "id" });
      }
    }
    return new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onupgradeneeded = () => {
        ensure(request.result);
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("quizzes", "readwrite");
        tx.objectStore("quizzes").clear();
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      request.onerror = () => reject(request.error);
    });
  }, DB_NAME);
}

export async function seedResults(
  page: Page,
  results: Array<Record<string, unknown>>
): Promise<void> {
  await page.evaluate(({ dbName, data }) => {
    function ensure(db: IDBDatabase): void {
      if (!db.objectStoreNames.contains("files")) {
        db.createObjectStore("files", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("quizzes")) {
        db.createObjectStore("quizzes", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("results")) {
        db.createObjectStore("results", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("sessions")) {
        db.createObjectStore("sessions", { keyPath: "id" });
      }
    }
    return new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onupgradeneeded = () => {
        ensure(request.result);
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("results", "readwrite");
        const store = tx.objectStore("results");
        for (const result of data) {
          store.add(result);
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
  }, { dbName: DB_NAME, data: results });
}

export async function seedSessions(
  page: Page,
  sessions: Array<Record<string, unknown>>
): Promise<void> {
  await page.evaluate(({ dbName, data }) => {
    function ensure(db: IDBDatabase): void {
      if (!db.objectStoreNames.contains("files")) {
        db.createObjectStore("files", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("quizzes")) {
        db.createObjectStore("quizzes", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("results")) {
        db.createObjectStore("results", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("sessions")) {
        db.createObjectStore("sessions", { keyPath: "id" });
      }
    }
    return new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onupgradeneeded = () => {
        ensure(request.result);
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("sessions", "readwrite");
        const store = tx.objectStore("sessions");
        for (const session of data) {
          store.add(session);
        }
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
  }, { dbName: DB_NAME, data: sessions });
}

export async function countQuizzes(page: Page): Promise<number> {
  return page.evaluate((dbName) => {
    return new Promise<number>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("quizzes")) {
          db.createObjectStore("quizzes", { keyPath: "id", autoIncrement: true });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("quizzes", "readonly");
        const countRequest = tx.objectStore("quizzes").count();
        countRequest.onsuccess = () => {
          db.close();
          resolve(countRequest.result);
        };
        countRequest.onerror = () => {
          db.close();
          reject(countRequest.error);
        };
      };
      request.onerror = () => reject(request.error);
    });
  }, DB_NAME);
}

export async function getQuizzes(page: Page): Promise<Array<Record<string, unknown>>> {
  return page.evaluate((dbName) => {
    return new Promise<Array<Record<string, unknown>>>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("quizzes")) {
          db.createObjectStore("quizzes", { keyPath: "id", autoIncrement: true });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("quizzes", "readonly");
        const getAll = tx.objectStore("quizzes").getAll();
        getAll.onsuccess = () => {
          db.close();
          resolve(getAll.result as Array<Record<string, unknown>>);
        };
        getAll.onerror = () => {
          db.close();
          reject(getAll.error);
        };
      };
      request.onerror = () => reject(request.error);
    });
  }, DB_NAME);
}

export async function seedFile(
  page: Page,
  file: Record<string, unknown>
): Promise<number> {
  return page.evaluate(({ dbName, data }) => {
    function ensure(db: IDBDatabase): void {
      if (!db.objectStoreNames.contains("files")) {
        db.createObjectStore("files", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("quizzes")) {
        db.createObjectStore("quizzes", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("results")) {
        db.createObjectStore("results", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("sessions")) {
        db.createObjectStore("sessions", { keyPath: "id" });
      }
    }
    return new Promise<number>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onupgradeneeded = () => {
        ensure(request.result);
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("files", "readwrite");
        const store = tx.objectStore("files");
        const addReq = store.add(data);
        addReq.onsuccess = () => {
          db.close();
          resolve(addReq.result as number);
        };
        addReq.onerror = () => {
          db.close();
          reject(addReq.error);
        };
      };
      request.onerror = () => {
        reject(request.error);
      };
    });
  }, { dbName: DB_NAME, data: file });
}

export async function seedCompletedSession(
  page: Page,
  {
    session,
    results,
  }: { session: Record<string, unknown>; results: Array<Record<string, unknown>> }
): Promise<void> {
  await page.evaluate(({ dbName, ses, res }) => {
    function ensure(db: IDBDatabase): void {
      if (!db.objectStoreNames.contains("files")) {
        db.createObjectStore("files", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("quizzes")) {
        db.createObjectStore("quizzes", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("results")) {
        db.createObjectStore("results", { keyPath: "id", autoIncrement: true });
      }
      if (!db.objectStoreNames.contains("sessions")) {
        db.createObjectStore("sessions", { keyPath: "id" });
      }
    }
    return new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onupgradeneeded = () => {
        ensure(request.result);
      };
      request.onsuccess = () => {
        const db = request.result;

        const sesTx = db.transaction("sessions", "readwrite");
        const sesStore = sesTx.objectStore("sessions");
        sesStore.add(ses);
        sesTx.oncomplete = () => {
          const resTx = db.transaction("results", "readwrite");
          const resStore = resTx.objectStore("results");
          for (const result of res) {
            resStore.add(result);
          }
          resTx.oncomplete = () => {
            db.close();
            resolve();
          };
          resTx.onerror = () => reject(resTx.error);
        };
        sesTx.onerror = () => reject(sesTx.error);
      };
      request.onerror = () => reject(request.error);
    });
  }, { dbName: DB_NAME, ses: session, res: results });
}
