import { expect, jest, test } from "@jest/globals";
import { JSDOM } from "jsdom";
import { extractReceiptData } from "@/utils/extractReceiptData";
import { parseWebViewMessage } from "@/utils/parseWebViewMessage";

test("waits for receipt rows and reads localized amounts from a rendered table", () => {
  jest.useFakeTimers();
  const postMessage = jest.fn();
  const { window } = new JSDOM("<main></main>", { runScripts: "outside-only" });
  Object.assign(window, { ReactNativeWebView: { postMessage }, setTimeout });

  try {
    window.eval(extractReceiptData);
    expect(postMessage).not.toHaveBeenCalled();

    window.document.body.innerHTML = `
      <dl>
        <dt>Comerciant</dt><dd>Magazin</dd>
        <dt>Adresa</dt><dd>Chișinău</dd>
        <dt>Subtotal</dt><dd>1 200,00</dd>
        <dt>TVA</dt><dd>34,50</dd>
        <dt>Total de plată</dt><dd>1.234,50 MDL</dd>
      </dl>
      <table>
        <thead><tr>
          <th>#</th><th>Denumire</th><th>Cantitate</th>
          <th>Preț unitar</th><th>Valoare</th><th>TVA</th>
        </tr></thead>
        <tbody><tr>
          <td>1</td><td>Pâine</td><td>0,25</td>
          <td>1 234,50</td><td>308.63</td><td>20%</td>
        </tr></tbody>
      </table>`;

    jest.advanceTimersByTime(600);
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(parseWebViewMessage(postMessage.mock.calls[0][0])).toMatchObject({
      items: [
        {
          index: 1,
          name: "Pâine",
          qty: 0.25,
          unitPrice: 1234.5,
          total: 308.63,
          vatRate: 20,
        },
      ],
      merchant: "Magazin",
      address: "Chișinău",
      subtotal: 1200,
      tax: 34.5,
      total: 1234.5,
      currency: "MDL",
    });
  } finally {
    window.close();
    jest.useRealTimers();
  }
});

test("reads paired product rows and VAT groups in the SFS printed receipt", () => {
  jest.useFakeTimers();
  const postMessage = jest.fn();
  const { window } = new JSDOM(
    `<form id="newFormTest">
      <div class="grid">
        <div class="px-5 font-monospace">
          <div><p>Magazin de test</p></div>
          <div><p>COD FISCAL: 0000000000000</p></div>
          <div><p>Chișinău</p></div>
          <div><p>NUMARUL DE ÎNREGISTRARE: H000000000</p></div>
          <div><p>-----</p></div>
          <div><span>Orez cu ciuperci</span><span>0,200 × 115,00</span></div>
          <div><span></span><span>23.00 B</span></div>
          <div><span>Apă 500 ml</span><span>2.000 x 4.50</span></div>
          <div><span></span><span>9.00 A</span></div>
          <div><p>-----</p></div>
          <div><span>TOTAL</span><span>32.00</span></div>
          <div><span>TVA B 8.00%</span><span>1.70</span></div>
          <div><span>TVA A 20.00%</span><span>1.50</span></div>
          <div><span>CARD</span><span>32.00</span></div>
          <div><span>DATA 17.12.2026</span><span>ORA 15:38:15</span></div>
          <div><span>BON FISCAL</span><span>№: 0066</span></div>
          <div><span>NUMĂRUL FABRICĂRII</span><span>70000000</span></div>
        </div>
      </div>
    </form>`,
    { runScripts: "outside-only" },
  );
  Object.assign(window, { ReactNativeWebView: { postMessage }, setTimeout });

  try {
    window.eval(extractReceiptData);
    jest.advanceTimersByTime(300);
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(parseWebViewMessage(postMessage.mock.calls[0][0])).toMatchObject({
      items: [
        {
          index: 1,
          name: "Orez cu ciuperci",
          qty: 0.2,
          unitPrice: 115,
          total: 23,
          vatRate: 8,
        },
        {
          index: 2,
          name: "Apă 500 ml",
          qty: 2,
          unitPrice: 4.5,
          total: 9,
          vatRate: 20,
        },
      ],
      merchant: "Magazin de test",
      address: "Chișinău",
      tax: 3.2,
      total: 32,
      date: "2026-12-17",
      receiptNumber: "0066",
      fiscalCode: "0000000000000",
      registrationNumber: "H000000000",
    });
  } finally {
    window.close();
    jest.useRealTimers();
  }
});
