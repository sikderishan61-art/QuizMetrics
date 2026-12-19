"""Probes backend/app/services/csv_validation.py with edge-case CSVs and prints what it decides.

It asserts nothing: read the output and compare with what you intend. Runs the real
check_quiz_csv, so it needs the backend's dependencies (pandas, numpy, pydantic).
"""
import sys, io
import pathlib
# Usage:  python3 qa/probe_csv_validation.py            (run from the repo root; uses the real backend/app)
BACKEND = pathlib.Path(__file__).resolve().parent.parent / "backend"
sys.path[:0] = [str(BACKEND)]
if len(sys.argv) > 1:  # optional extra import path, e.g. stand-ins for modules that are absent
    sys.path.append(sys.argv[1])
from app.services.csv_validation import check_quiz_csv
H = "student_id,question_id,topic,marks_obtained,max_marks\n"
def run(label, body, header=H, **kw):
    raw = body if isinstance(body, bytes) else (header + body).encode("utf-8")
    try:
        rep, df = check_quiz_csv(raw, max_bytes=10**7, max_rows=kw.get("max_rows", 1000), max_errors=kw.get("max_errors", 100))
        out = [(e.code, e.row, e.column) for e in rep.errors]
        print(f"{label:<46} valid={rep.valid} rows={rep.summary.total_rows} bad={rep.summary.invalid_rows} {out}")
    except Exception as e:
        print(f"{label:<46} RAISED {type(e).__name__} code={getattr(e,'code',None)}: {str(e)[:70]}")
run("plain valid", "A,Q1,T,1,2\n")
run("CRLF endings", "A,Q1,T,1,2\r\nB,Q1,T,2,2\r\n")
run("BOM + valid", b"\xef\xbb\xbf" + (H + "A,Q1,T,1,2\n").encode())
run("no trailing newline", "A,Q1,T,1,2")
run("scientific 1e1 / 2e0", "A,Q1,T,1e1,2e1\n")
run("leading dot .5 / 1.", "A,Q1,T,.5,1.\n")
run("plus sign +1", "A,Q1,T,+1,2\n")
run("underscore 1_0 (float() accepts)", "A,Q1,T,1_0,20\n")
run("hex 0x1", "A,Q1,T,0x1,2\n")
run("Infinity", "A,Q1,T,Infinity,2\n")
run("nan", "A,Q1,T,nan,2\n")
run("max_marks = inf", "A,Q1,T,1,inf\n")
run("arabic-indic digit", "A,Q1,T,\u0661,2\n")
run("comma decimal '1,5' quoted", 'A,Q1,T,"1,5",2\n')
run("semicolon-delimited file", "student_id;question_id;topic;marks_obtained;max_marks\nA;Q1;T;1;2\n", header="")
run("whitespace around values", " A , Q1 , T , 1 , 2 \n")
run("same pair differing only by case", "A,Q1,T,1,2\na,Q1,T,1,2\n")
run("dup pair, 3 times", "A,Q1,T,1,2\nA,Q1,T,1,2\nA,Q1,T,1,2\n")
run("quoted newline in topic, then bad row", 'A,Q1,"Alg\nebra",1,2\nB,Q1,T,9,2\n')
run("blank + comma-only lines skipped", "A,Q1,T,1,2\n\n,,,,\nB,Q1,T,1,2\n")
run("too few values", "A,Q1,T,1\n")
run("too many values", "A,Q1,T,1,2,3\n")
run("negative max_marks", "A,Q1,T,1,-2\n")
run("negative marks AND exceeds", "A,Q1,T,-1,-2\n")
run("marks == max", "A,Q1,T,2,2\n")
run("marks 0", "A,Q1,T,0,2\n")
run("fractional marks 2.5/5", "A,Q1,T,2.5,5\n")
run("huge 1e400", "A,Q1,T,1e400,2\n")
run("header case/space ' Student_ID '", "A,Q1,T,1,2\n", header=" Student_ID , QUESTION_ID ,Topic,Marks_Obtained,MAX_MARKS\n")
run("duplicate header col", "A,Q1,T,1,2\n", header="student_id,student_id,question_id,topic,marks_obtained,max_marks\n")
run("only BOM", b"\xef\xbb\xbf")
run("whitespace only", b"   \n  \n")
run("NUL byte", b"student_id,question_id,topic,marks_obtained,max_marks\nA,Q1,T,1,2\x00\n")
run("unterminated quote", 'A,Q1,"T,1,2\nB,Q1,T,1,2\n')
run("row limit exactly 2 with max_rows=2", "A,Q1,T,1,2\nB,Q1,T,1,2\n", max_rows=2)
run("row limit exceeded max_rows=2", "A,Q1,T,1,2\nB,Q1,T,1,2\nC,Q1,T,1,2\n", max_rows=2)
run("huge field > csv field limit", "A,Q1," + "x"*200000 + ",1,2\n")
run("Latin-1 byte", b"student_id,question_id,topic,marks_obtained,max_marks\nA,Q1,Caf\xe9,1,2\n")
