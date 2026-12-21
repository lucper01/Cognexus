"""Generate local nearest-neighbour scores for a Cognexus project, without uploading papers."""
import argparse
import json
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path)
    parser.add_argument("--out", type=Path, default=Path("specter-links.json"))
    parser.add_argument("--batch", type=int, default=4)
    args = parser.parse_args()
    if args.batch < 1 or args.out.resolve() == args.project.resolve():
        parser.error("Choose a positive batch size and a separate output file.")
    docs = [x for x in json.loads(args.project.read_text(encoding="utf-8-sig"))["nodes"]
            if x.get("type") == "article" and x.get("title")]
    if len(docs) < 2:
        parser.error("At least two articles are required.")
    import torch
    from transformers import AutoModel, AutoTokenizer
    model_id = "allenai/specter"
    tok = AutoTokenizer.from_pretrained("sentence-transformers/allenai-specter")
    model = AutoModel.from_pretrained("sentence-transformers/allenai-specter", use_safetensors=True).eval()
    vectors = []
    with torch.inference_mode():
        for start in range(0, len(docs), args.batch):
            text = [x["title"] + tok.sep_token + (x.get("summary") or "")
                    for x in docs[start:start + args.batch]]
            batch = tok(text, padding=True, truncation=True, max_length=512, return_tensors="pt")
            vectors.append(model(**batch).last_hidden_state[:, 0, :].cpu())
            print(min(start + args.batch, len(docs)), "/", len(docs))
    vec = torch.nn.functional.normalize(torch.cat(vectors), dim=1)
    pairs = {}
    for start in range(0, len(docs), 128):
        scores = vec[start:start + 128] @ vec.T
        for offset, row in enumerate(scores):
            i = start + offset
            row[i] = -float("inf")
            for j in row.topk(min(12, len(docs)-1)).indices.tolist():
                if row[j] > 0:
                    pairs[tuple(sorted((i, j)))] = round(float(row[j]), 6)
    result = {"model": model_id, "links": [[docs[i]["id"], docs[j]["id"], s]
                                            for (i, j), s in pairs.items()]}
    args.out.write_text(json.dumps(result), encoding="utf-8")


if __name__ == "__main__":
    main()
