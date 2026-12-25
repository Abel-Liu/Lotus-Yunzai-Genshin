import { zipSync, strToU8 } from "fflate";
import { writeFile, rename, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tables, type Snapshot } from "./snapshot.ts";
import { privateDir } from "./client.ts";

const escape = (s: string) =>
  s
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function workbook(data: Snapshot) {
  const files: Record<string, Uint8Array> = {};
  const put = (name: string, xml: string) => {
    files[name] = strToU8('<?xml version="1.0" encoding="UTF-8"?>' + xml);
  };
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const relations = (body: string) =>
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    body +
    "</Relationships>";
  const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  let links = "",
    names = "",
    types = "";
  put("_rels/.rels", relations(`<Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/>`));
  Object.entries(tables(data)).forEach(([name, rows], i) => {
    const id = i + 1,
      path = "worksheets/sheet" + id + ".xml";
    names += `<sheet name="${escape(name)}" sheetId="${id}" r:id="rId${id}"/>`;
    links += `<Relationship Id="rId${id}" Type="${rel}/worksheet" Target="${path}"/>`;
    types += `<Override PartName="/xl/${path}" ContentType="${mime}worksheet+xml"/>`;
    const body = rows
      .map(
        (row, n) =>
          '<row r="' +
          (n + 1) +
          '">' +
          row
            .map((v, j) => {
              const addr = String.fromCharCode(65 + j) + (n + 1);
              return typeof v === "number"
                ? `<c r="${addr}"><v>${v}</v></c>`
                : `<c r="${addr}" t="inlineStr"><is><t>${escape(v ?? "未知")}</t></is></c>`;
            })
            .join("") +
          "</row>",
      )
      .join("");
    const last = String.fromCharCode(64 + rows[0]!.length) + rows.length;
    put(
      "xl/" + path,
      `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="20" width="21" customWidth="1"/></cols><sheetData>${body}</sheetData><autoFilter ref="A1:${last}"/></worksheet>`,
    );
  });
  put("xl/workbook.xml", `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${names}</sheets></workbook>`);
  put("xl/_rels/workbook.xml.rels", relations(links));
  put(
    "[Content_Types].xml",
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/>${types}</Types>`,
  );
  return zipSync(files);
}
export function archive(root: string, uid: string) {
  if (!/^[1-9]\d{8,9}$/.test(uid)) throw Error("UID 无效");
  const dir = join(root, "accounts", uid),
    latest = join(dir, "latest.json");
  async function save(data: Snapshot) {
    if (data.account.uid !== uid) throw Error("账号不匹配");
    const history = join(dir, "history");
    await privateDir(history);
    const stamp = data.updatedAt.replaceAll(":", "-");
    const staging = join(history, ".tmp-" + crypto.randomUUID());
    await mkdir(staging, { mode: 0o700 });
    const json = JSON.stringify(data, null, 2);
    await writeFile(join(staging, "account.json"), json, { mode: 0o600 });
    await writeFile(join(staging, "account.xlsx"), workbook(data), { mode: 0o600 });
    await rename(staging, join(history, stamp));
    const tmp = latest + "." + crypto.randomUUID();
    await writeFile(tmp, JSON.stringify({ stamp }), { mode: 0o600 });
    await rename(tmp, latest);
  }
  async function current() {
    if (!(await Bun.file(latest).exists())) return;
    const { stamp } = await Bun.file(latest).json();
    if (typeof stamp !== "string" || !/^[0-9T.Z-]+$/.test(stamp)) throw Error("快照索引无效");
    return join(dir, "history", stamp);
  }
  return { save, current };
}
