"""Draw confusion-matrix heatmaps from the saved evaluation reports.

No retraining: reads the counts already stored in reports/evaluation_v1.json and
reports/evaluation_v2.json, and the class order from contract.json.
Writes PNGs to reports/figures/ for use in slides.

Run from the ml folder:  python -m src.plot_confusion

Cells are shaded by row share (recall per actual class), so the small "critical"
class (12 rows) is not washed out by the large "low" class. Each cell shows the
count and the row percentage. Dataset is synthetic; the figures say so.
"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # file output only, no window
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib.colors import LinearSegmentedColormap  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
REPORTS = ROOT / "reports"
OUT = REPORTS / "figures"

LABELS = json.loads((ROOT / "contract.json").read_text())["labels"]

# One-hue sequential ramp (blue, light -> dark), from white so 0 recedes.
SEQ = LinearSegmentedColormap.from_list(
    "seq_blue",
    ["#ffffff", "#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"],
)
INK = "#1f1f1f"       # primary text
INK_MUTED = "#5c5c5c"  # secondary text
GRID = "#ffffff"       # 2px surface gap between cells


def load_matrices():
    """Return [(file_stem, title, matrix, macro_f1, accuracy_or_None)]."""
    v1 = json.loads((REPORTS / "evaluation_v1.json").read_text())
    v2 = json.loads((REPORTS / "evaluation_v2.json").read_text())
    out = []
    names = {"dummy": "Baseline (always 'low')", "decision_tree": "v1 Decision tree"}
    for key, m in v1["models"].items():
        acc = m.get("classification_report", {}).get("accuracy")
        out.append((f"cm_v1_{key}", names.get(key, key), np.array(m["confusion_matrix"]),
                    m.get("macro_f1"), acc))
    m2 = v2["metrics"]
    out.append(("cm_v2_random_forest", "v2 Random forest", np.array(m2["confusion_matrix"]),
                m2.get("macro_f1"), m2.get("classification_report", {}).get("accuracy")))
    return out, v1.get("test_rows"), v2.get("test_rows")


def draw(ax, cm, title, macro_f1, acc):
    rows = cm.sum(axis=1, keepdims=True)
    share = np.divide(cm, rows, out=np.zeros_like(cm, dtype=float), where=rows > 0)
    ax.imshow(share, cmap=SEQ, vmin=0, vmax=1)

    n = len(LABELS)
    for i in range(n):
        for j in range(n):
            dark = share[i, j] > 0.55
            color = "#ffffff" if dark else INK
            ax.text(j, i - 0.1, f"{cm[i, j]}", ha="center", va="center",
                    fontsize=13, fontweight="bold", color=color)
            ax.text(j, i + 0.22, f"{share[i, j]:.0%}", ha="center", va="center",
                    fontsize=9, color="#ffffff" if dark else INK_MUTED)

    ax.set_xticks(range(n), LABELS)
    ax.set_yticks(range(n), LABELS)
    ax.set_xlabel("Predicted level", color=INK_MUTED)
    ax.set_ylabel("Actual level", color=INK_MUTED)
    ax.xaxis.set_label_position("top")
    ax.xaxis.tick_top()
    ax.tick_params(length=0, colors=INK)
    # 2px surface gap between cells
    ax.set_xticks(np.arange(-0.5, n, 1), minor=True)
    ax.set_yticks(np.arange(-0.5, n, 1), minor=True)
    ax.grid(which="minor", color=GRID, linewidth=2)
    ax.tick_params(which="minor", length=0)
    for s in ax.spines.values():
        s.set_visible(False)

    stats = []
    if acc is not None:
        stats.append(f"accuracy {acc:.1%}")
    if macro_f1 is not None:
        stats.append(f"macro-F1 {macro_f1:.2f}")
    ax.set_title(title + ("\n" + " · ".join(stats) if stats else ""),
                 color=INK, fontsize=12, pad=12, loc="left")


FOOT = "Synthetic test set ({rows} rows, held-out sessions). Shade = share of the actual class."


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    mats, rows_v1, rows_v2 = load_matrices()

    for stem, title, cm, f1, acc in mats:
        fig, ax = plt.subplots(figsize=(5.4, 5.4), dpi=200)
        draw(ax, cm, title, f1, acc)
        rows = rows_v2 if stem.startswith("cm_v2") else rows_v1
        fig.text(0.02, 0.01, FOOT.format(rows=rows), fontsize=7.5, color=INK_MUTED)
        fig.tight_layout(rect=(0, 0.03, 1, 1))
        path = OUT / f"{stem}.png"
        fig.savefig(path, facecolor="white")
        plt.close(fig)
        print(f"wrote {path.relative_to(ROOT)}")

    # Side-by-side comparison for one slide.
    fig, axes = plt.subplots(1, len(mats), figsize=(5.0 * len(mats), 5.4), dpi=200)
    for ax, (_, title, cm, f1, acc) in zip(axes, mats):
        draw(ax, cm, title, f1, acc)
    fig.text(0.01, 0.01, FOOT.format(rows=rows_v2), fontsize=8, color=INK_MUTED)
    fig.tight_layout(rect=(0, 0.03, 1, 1))
    path = OUT / "cm_comparison.png"
    fig.savefig(path, facecolor="white")
    plt.close(fig)
    print(f"wrote {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
