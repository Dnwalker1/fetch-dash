"""Likeness test driver: match (and optionally paint) a list of photos into out/likeness/<name>/.
  python likeness.py --spend X.json [--match-only] [--model M] photo...
"""
import argparse, json, sys, types
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import mypet, openai_api as O

ap = argparse.ArgumentParser()
ap.add_argument('photos', nargs='+', type=Path)
ap.add_argument('--spend', required=True)
ap.add_argument('--budget', type=float, default=12)
ap.add_argument('--match-only', action='store_true')
ap.add_argument('--model')
ap.add_argument('--out', default=str(HERE / 'out' / 'likeness'))
ap.add_argument('--quality', default='medium')
ap.add_argument('--face', default='show')
a = ap.parse_args()
if a.model:
    O.RATES[a.model] = O.RATES[O.IMAGE_MODEL]; O.IMAGE_MODEL = a.model
mypet.OUT = Path(a.out)
budget = O.Budget(Path(a.spend), a.budget)
for ph in a.photos:
    name = ph.stem
    dest = mypet.OUT / name
    dest.mkdir(parents=True, exist_ok=True)
    rep = dest / 'report.json'
    try:
        if a.match_only:
            if rep.exists():
                continue
            m = mypet.match(mypet._load_photo(ph), budget, f'{name}: match')
            rep.write_text(json.dumps({'name': name, 'match': m}, indent=1))
            print(f'{name}: {m.get("look_id")} ({m.get("confidence")}) {m.get("why")}', flush=True)
        else:
            args = types.SimpleNamespace(name=name, look=None, reuse=True, layout='one', back='paint', bg='transparent', quality=a.quality, steady=0.5, face=a.face)
            r = mypet.paint_one(ph, args, budget)
    except O.OpenAIError as e:
        print(f'{name}: {e}', flush=True)
        (dest / 'error.txt').write_text(str(e))
    except SystemExit as e:
        print(e, flush=True); break
print(f'spent ${budget.total:.3f}', flush=True)
