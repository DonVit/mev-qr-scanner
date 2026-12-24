import { fireEvent, render, screen } from "@testing-library/react-native";
import { ReceiptTable } from "@/components/receipt/ReceiptTable";

test("shows and clears the active sort direction on repeated header presses", async () => {
  await render(
    <ReceiptTable
      data={{
        items: [{ index: 1, name: "Apples", qty: 2, unitPrice: 3, total: 6 }],
      }}
      total={6}
      currency="MDL"
    />,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Qty" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Qty, sorted ascending" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Qty, sorted descending" }),
  );
  expect(screen.getByRole("button", { name: "Qty" })).toBeOnTheScreen();
});
