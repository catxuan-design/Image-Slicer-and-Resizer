from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

from PIL import Image


@dataclass
class TierSettings:
    width: int
    height: int
    margin: int = 0
    zoom: float = 1.0
    offset_x: float = 0.0
    offset_y: float = 0.0

    def validate(self) -> None:
        if self.width < 1 or self.height < 1:
            raise ValueError("输出尺寸必须大于 0")
        if self.margin < 0 or self.margin * 2 >= min(self.width, self.height):
            raise ValueError("边距不能为负，且必须小于短边的一半")
        if not 0.05 <= self.zoom <= 20:
            raise ValueError("缩放必须在 5% 到 2000% 之间")


def content_bbox(image: Image.Image) -> tuple[int, int, int, int]:
    """Return the non-transparent bounds, falling back to the whole image."""
    rgba = image.convert("RGBA")
    bbox = rgba.getchannel("A").getbbox()
    return bbox or (0, 0, rgba.width, rgba.height)


def render_tier(image: Image.Image, settings: TierSettings) -> Image.Image:
    settings.validate()
    rgba = image.convert("RGBA")
    subject = rgba.crop(content_bbox(rgba))
    available_w = settings.width - settings.margin * 2
    available_h = settings.height - settings.margin * 2
    fit_scale = min(available_w / subject.width, available_h / subject.height)
    scale = max(0.0001, fit_scale * settings.zoom)
    target_w = max(1, round(subject.width * scale))
    target_h = max(1, round(subject.height * scale))
    subject = subject.resize((target_w, target_h), Image.Resampling.LANCZOS)

    result = Image.new("RGBA", (settings.width, settings.height), (0, 0, 0, 0))
    x = round((settings.width - target_w) / 2 + settings.offset_x)
    y = round((settings.height - target_h) / 2 + settings.offset_y)
    result.alpha_composite(subject, (x, y))
    return result


def make_filename(template: str, source: Path, settings: TierSettings, extension: str) -> str:
    values = {
        "name": source.stem,
        "width": settings.width,
        "height": settings.height,
        "size": f"{settings.width}x{settings.height}",
        "ext": extension.lower(),
    }
    try:
        stem = template.format(**values).strip()
    except KeyError as exc:
        raise ValueError(f"未知命名参数: {{{exc.args[0]}}}") from exc
    if not stem:
        raise ValueError("文件名模板不能为空")
    invalid = '<>:"/\\|?*'
    stem = "".join("_" if char in invalid else char for char in stem)
    return f"{stem}.{extension.lower()}"


def export_images(
    paths: Iterable[Path],
    tiers: Iterable[TierSettings],
    folder_name: str,
    template: str,
    extension: str = "png",
) -> list[Path]:
    sources = list(paths)
    if not sources:
        return []

    destination = sources[0].parent / folder_name
    destination.mkdir(parents=True, exist_ok=True)
    outputs: list[Path] = []
    batch_targets: set[Path] = set()
    for source in sources:
        with Image.open(source) as image:
            image.load()
            for tier in tiers:
                rendered = render_tier(image, tier)
                target = destination / make_filename(template, source, tier, extension)
                if target in batch_targets:
                    base = target.stem
                    sequence = 2
                    while target in batch_targets:
                        target = destination / f"{base}_{sequence}{target.suffix}"
                        sequence += 1
                if extension.lower() in {"jpg", "jpeg"}:
                    background = Image.new("RGB", rendered.size, "white")
                    background.paste(rendered, mask=rendered.getchannel("A"))
                    background.save(target, quality=95, subsampling=0)
                else:
                    rendered.save(target)
                batch_targets.add(target)
                outputs.append(target)
    return outputs
