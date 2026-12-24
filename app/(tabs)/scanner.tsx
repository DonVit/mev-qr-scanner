import { QRScanner } from "@/components/scanner/QRScanner";
import { ReceiptStorageGate } from "@/components/ui/ReceiptStorageGate";

export default function ScannerScreen() {
  return (
    <ReceiptStorageGate>
      <QRScanner />
    </ReceiptStorageGate>
  );
}
