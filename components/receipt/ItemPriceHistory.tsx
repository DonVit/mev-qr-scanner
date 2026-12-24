import { useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  useColorScheme,
  View,
} from "react-native";
import Svg, {
  Circle,
  Line,
  Polyline,
  Text as ChartText,
} from "react-native-svg";
import { formatReceiptAmount } from "@/utils/formatReceiptAmount";
import type { ItemPriceSeries } from "@/utils/receiptHistory";

export function ItemPriceHistory({ series }: { series: ItemPriceSeries[] }) {
  const [selectedKey, setSelectedKey] = useState<string>();
  const selected = series.find(({ key }) => key === selectedKey) ?? series[0];
  if (!selected) return null;
  const multipleCurrencies =
    new Set(series.map(({ currency }) => currency)).size > 1;

  return (
    <View className="gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
      <Text
        accessibilityRole="header"
        className="text-lg font-semibold text-ink dark:text-white"
      >
        Price history
      </Text>
      {series.length > 1 ? (
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
        >
          <View className="flex-row gap-2">
            {series.map(({ key, name, currency }) => {
              const active = key === selected.key;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  className={
                    "min-h-11 max-w-56 justify-center rounded-xl px-3 " +
                    (active
                      ? "bg-emerald-100 dark:bg-pine"
                      : "bg-slate-100 dark:bg-slate-700")
                  }
                  onPress={() => setSelectedKey(key)}
                >
                  <Text
                    numberOfLines={1}
                    className="font-semibold text-ink dark:text-white"
                  >
                    {multipleCurrencies ? name + " · " + currency : name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      ) : (
        <Text className="font-semibold text-ink dark:text-white">
          {selected.name}
        </Text>
      )}
      <PriceChart key={selected.key} series={selected} />
    </View>
  );
}

const chartHeight = 158;
const plotTop = 12;
const plotBottom = chartHeight - 26;

function PriceChart({
  series: { name, currency, points },
}: {
  series: ItemPriceSeries;
}) {
  const [width, setWidth] = useState(320);
  const [selectedDate, setSelectedDate] = useState<string>();
  const dark = useColorScheme() === "dark";
  const stroke = dark ? "#C7F17B" : "#135243";
  const grid = dark ? "#475569" : "#CBD5E1";
  const labelColor = dark ? "#CBD5E1" : "#475569";
  const cardColor = dark ? "#1E293B" : "#FFFFFF";

  const prices = points.map(({ unitPrice }) => unitPrice);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const padding = Math.max(
    (high - low) * 0.12,
    high === low ? Math.abs(high) * 0.04 : 0,
    0.02,
  );
  const minPrice = low < 0 ? low - padding : Math.max(0, low - padding);
  const maxPrice = high + padding;
  const ticks = [minPrice, (minPrice + maxPrice) / 2, maxPrice].map(
    (value) => ({
      label: formatReceiptAmount(value),
      y:
        plotBottom -
        ((value - minPrice) / (maxPrice - minPrice)) * (plotBottom - plotTop),
    }),
  );
  const left = Math.max(...ticks.map(({ label }) => label.length)) * 6 + 10;
  const right = Math.max(left + 1, width - 12);
  const start = Date.parse(points[0].date);
  const end = Date.parse(points[points.length - 1].date);

  const plotted = points.map((point) => ({
    ...point,
    x:
      left +
      ((Date.parse(point.date) - start) / (end - start)) * (right - left),
    y:
      plotBottom -
      ((point.unitPrice - minPrice) / (maxPrice - minPrice)) *
        (plotBottom - plotTop),
  }));
  const selectedIndex = plotted.findIndex(({ date }) => date === selectedDate);
  const activeIndex = selectedIndex < 0 ? plotted.length - 1 : selectedIndex;
  const active = plotted[activeIndex];
  const activePrice = formatReceiptAmount(active.unitPrice, currency);

  function moveSelection(offset: number) {
    const index = Math.min(
      plotted.length - 1,
      Math.max(0, activeIndex + offset),
    );
    setSelectedDate(plotted[index].date);
  }

  return (
    <View className="gap-2">
      <View className="flex-row flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <View>
          <Text className="text-xs text-slate-600 dark:text-slate-300">
            Unit price
          </Text>
          <Text className="text-xl font-bold text-pine dark:text-mint">
            {activePrice}
          </Text>
        </View>
        <View className="items-end">
          <Text className="text-sm font-medium text-ink dark:text-white">
            {active.date}
          </Text>
          {active.observations > 1 && (
            <Text className="text-xs text-slate-600 dark:text-slate-300">
              Average of {active.observations} prices
            </Text>
          )}
        </View>
      </View>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel={`Unit price history for ${name}`}
        accessibilityValue={{ text: `${active.date}, ${activePrice}` }}
        accessibilityActions={[
          { name: "increment", label: "Next receipt date" },
          { name: "decrement", label: "Previous receipt date" },
        ]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (actionName === "increment") moveSelection(1);
          else if (actionName === "decrement") moveSelection(-1);
        }}
        onLayout={({ nativeEvent: { layout } }) => {
          if (layout.width > 0) setWidth(Math.round(layout.width));
        }}
        onPress={({ nativeEvent: { locationX } }) => {
          const nearest = plotted.reduce((best, point) =>
            Math.abs(point.x - locationX) < Math.abs(best.x - locationX)
              ? point
              : best,
          );
          setSelectedDate(nearest.date);
        }}
      >
        <View pointerEvents="none">
          <Svg
            width="100%"
            height={chartHeight}
            viewBox={`0 0 ${width} ${chartHeight}`}
          >
            {ticks.map(({ y }) => (
              <Line
                key={y}
                x1={left}
                x2={right}
                y1={y}
                y2={y}
                stroke={grid}
                strokeDasharray="3 4"
              />
            ))}
            {ticks.map(({ label, y }) => (
              <ChartText
                key={y}
                x={left - 6}
                y={y + 4}
                textAnchor="end"
                fontSize={11}
                fill={labelColor}
              >
                {label}
              </ChartText>
            ))}
            <Line
              x1={active.x}
              x2={active.x}
              y1={plotTop}
              y2={plotBottom}
              stroke={grid}
            />
            <Polyline
              points={plotted.map(({ x, y }) => `${x},${y}`).join(" ")}
              fill="none"
              stroke={stroke}
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
            {plotted.map(({ date, x, y }) => (
              <Circle
                key={date}
                cx={x}
                cy={y}
                r={date === active.date ? 5.5 : 3.5}
                fill={stroke}
                stroke={cardColor}
                strokeWidth={1.5}
              />
            ))}
            <ChartText
              x={left}
              y={chartHeight - 5}
              fontSize={11}
              fill={labelColor}
            >
              {points[0].date}
            </ChartText>
            <ChartText
              x={right}
              y={chartHeight - 5}
              textAnchor="end"
              fontSize={11}
              fill={labelColor}
            >
              {points[points.length - 1].date}
            </ChartText>
          </Svg>
        </View>
      </Pressable>
    </View>
  );
}
