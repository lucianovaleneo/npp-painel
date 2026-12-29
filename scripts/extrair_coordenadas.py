#!/usr/bin/env -S uv run --with pandas --with openpyxl
"""Gera data/coordenadas.js com a latitude/longitude das OS da carteira.

Uso:
  uv run --with pandas --with openpyxl scripts/extrair_coordenadas.py ../backlog_manut.xlsx

A carteira (BASE_PCP_CARTEIRA) não tem coordenadas. Elas vêm da aba BASE_EQM da mesma planilha,
usada SOMENTE para isso, ligada pela OS_CORRECAO. Quando a OS não tem ponto, vale o de outra OS na
mesma PLACA (mesmo poste), se todos os pontos daquela placa estiverem juntos.
Só usa a biblioteca padrão do Python.
"""
import html
import json
import re
import sys
import zipfile
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PERTO = 0.003  # graus (~300 m): acima disso a placa é ambígua e não é usada


def limpa(s):
    return re.sub(r"\s+", " ", s or "").strip()


def abas(caminho):
    z = zipfile.ZipFile(caminho)
    textos = [
        html.unescape("".join(re.findall(r"<t[^>]*>([^<]*)</t>", x)))
        for x in re.findall(r"<si>(.*?)</si>", z.read("xl/sharedStrings.xml").decode("utf8"), re.S)
    ]
    rels = {}
    for t in re.findall(r"<Relationship [^>]+>", z.read("xl/_rels/workbook.xml.rels").decode("utf8")):
        rels[re.search(r'\bId="([^"]+)"', t)[1]] = re.search(r'Target="([^"]+)"', t)[1]
    livro = z.read("xl/workbook.xml").decode("utf8")

    def ler(nome, campos):
        tag = next((t for t in re.findall(r"<sheet [^>]+>", livro) if f'name="{nome}"' in t), None)
        if not tag:
            sys.exit(f"Aba {nome} não encontrada em {caminho}")
        alvo = rels[re.search(r'r:id="([^"]+)"', tag)[1]].lstrip("/")
        xml = z.read(alvo if alvo.startswith("xl/") else "xl/" + alvo).decode("utf8")
        cab = None
        for linha in re.finditer(r"<row .*?</row>", xml, re.S):
            d = {}
            for a, b in re.findall(r"<c ([^>]*?)(?:/>|>(.*?)</c>)", linha[0], re.S):
                col = re.search(r'\br="([A-Z]+)', a)[1]
                if cab and col not in cab:
                    continue
                v = re.search(r"<v>(.*?)</v>", b, re.S)
                v = v[1] if v else "".join(re.findall(r"<t[^>]*>([^<]*)</t>", b))
                d[col] = textos[int(v)] if 't="s"' in a and v else html.unescape(v)
            if cab is None:
                cab = {c: n for c, n in d.items() if n in campos}
                falta = set(campos) - set(cab.values())
                if falta:
                    sys.exit(f"Colunas ausentes em {nome}: {', '.join(sorted(falta))}")
                continue
            yield {n: limpa(d.get(c, "")) for c, n in cab.items()}

    return ler


def ponto(lat, lng):
    try:
        a, b = round(float(lat), 6), round(float(lng), 6)
    except ValueError:
        return None
    return [a, b] if -34 <= a <= 6 and -75 <= b <= -28 else None  # dentro do Brasil


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    ler = abas(sys.argv[1])
    por_os, por_placa = {}, {}
    for r in ler("BASE_EQM", ["OS_CORRECAO", "REF_ELETRICA", "LATITUDE", "LONGITUDE"]):
        p = ponto(r["LATITUDE"], r["LONGITUDE"])
        if not p:
            continue
        por_os.setdefault(r["OS_CORRECAO"], p)
        if len(r["REF_ELETRICA"]) > 3:
            por_placa.setdefault(r["REF_ELETRICA"], []).append(p)

    saida = {"os": {}, "placa": {}}
    total = com_os = com_placa = 0
    for r in ler("BASE_PCP_CARTEIRA", ["OS_CORRECAO", "PLACA"]):
        if not r["OS_CORRECAO"]:
            continue
        total += 1
        if r["OS_CORRECAO"] in por_os:
            saida["os"][r["OS_CORRECAO"]] = por_os[r["OS_CORRECAO"]]
            com_os += 1
            continue
        ps = por_placa.get(r["PLACA"])
        if ps and max(p[0] for p in ps) - min(p[0] for p in ps) < PERTO and max(p[1] for p in ps) - min(p[1] for p in ps) < PERTO:
            saida["placa"][r["PLACA"]] = ps[0]
            com_placa += 1

    dados = {"geradoEm": datetime.now().isoformat(timespec="seconds"), "fonte": Path(sys.argv[1]).name + " · BASE_EQM", **saida}
    destino = RAIZ / "data" / "coordenadas.js"
    destino.write_text("window.OS_COORDS=" + json.dumps(dados, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf8")
    print(f"{total} linhas: {com_os} com ponto pela OS, {com_placa} pela placa, {total - com_os - com_placa} sem coordenada")
    print(f"{destino} ({destino.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
