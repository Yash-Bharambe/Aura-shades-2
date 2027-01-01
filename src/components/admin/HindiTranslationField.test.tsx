import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HindiTranslationField } from "./HindiTranslationField";

function TranslationHarness() {
  const [english, setEnglish] = useState("");
  const [hindi, setHindi] = useState("");
  return (
    <>
      <label>
        English
        <input
          aria-label="English"
          value={english}
          onChange={(event) => setEnglish(event.target.value)}
        />
      </label>
      <HindiTranslationField
        label="Hindi"
        englishText={english}
        value={hindi}
        onChange={setHindi}
      />
    </>
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("HindiTranslationField", () => {
  it("debounces, preserves manual edits, and translates again after clearing", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({ translatedText: "अनुवादित पाठ" })
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<TranslationHarness />);

    fireEvent.change(screen.getByLabelText("English"), {
      target: { value: "A classic frame" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
      await Promise.resolve();
    });
    expect(screen.getByDisplayValue("अनुवादित पाठ")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const hindiInput = screen.getByLabelText("Hindi");
    fireEvent.change(hindiInput, { target: { value: "मेरा अनुवाद" } });
    fireEvent.change(screen.getByLabelText("English"), {
      target: { value: "A new frame" },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
      await Promise.resolve();
    });
    expect(hindiInput).toHaveValue("मेरा अनुवाद");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.change(hindiInput, { target: { value: "" } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
      await Promise.resolve();
    });
    expect(hindiInput).toHaveValue("अनुवादित पाठ");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
