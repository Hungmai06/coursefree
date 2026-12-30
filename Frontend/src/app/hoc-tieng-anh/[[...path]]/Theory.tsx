type Example = { en?: string; vi?: string; incorrect?: string; correct?: string; explanation?: string };
type Section = { id: string; title: string; value?: string; detail?: string; items?: (string | Example)[] };
export function Theory({ theory }: { theory: { summary: string; sections: Section[] } }) {
  return (
    <div className="space-y-6 leading-7">
      <p className="text-base font-medium">{theory.summary}</p>
      {theory.sections.map((s, i) => (
        <section key={i} className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-3">
            <span className="grid place-items-center h-7 w-7 shrink-0 rounded-lg text-xs font-bold bg-blue-50 text-blue-700">
              {i + 1}
            </span>
            {s.title}
          </h2>
          {s.value && (
            <div className="border border-blue-100 rounded-xl overflow-hidden">
              <table className="w-full text-left table-fixed">
                <caption className="sr-only">{s.title}</caption>
                <tbody>
                  {s.value
                    .split(/;\s*/)
                    .filter(Boolean)
                    .map((line, j) => (
                      <tr className="border-b border-blue-100 last:border-0 bg-blue-50/60" key={j}>
                        <th className="w-12 text-center text-blue-600">{j + 1}</th>
                        <td className="p-3 font-semibold text-blue-950">{line}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
          {s.detail && <p className="text-slate-700">{s.detail}</p>}
          {s.items && (
            <ul
              className={
                'space-y-2 ' +
                (s.id === 'comparison'
                  ? 'p-4 bg-violet-50 rounded-xl'
                  : s.id === 'exam_method'
                    ? 'p-4 bg-amber-50 rounded-xl'
                    : '')
              }
            >
              {s.items.map((item, j) => (
                <li key={j}>
                  {typeof item === 'string' ? (
                    <p className="pl-5 relative">
                      <span className="absolute left-1 text-blue-500">•</span>
                      {item}
                    </p>
                  ) : (
                    <div className="bg-slate-50 rounded-xl p-4">
                      {item.en && (
                        <p lang="en" className="font-semibold">
                          {item.en}
                        </p>
                      )}
                      {item.vi && <p className="text-slate-600">{item.vi}</p>}
                      {item.incorrect && (
                        <p className="text-rose-700">
                          Sai · <del>{item.incorrect}</del>
                        </p>
                      )}
                      {item.correct && (
                        <p className="font-medium text-emerald-800">Đúng · {item.correct}</p>
                      )}
                      {item.explanation && (
                        <p className="text-blue-800 mt-1">
                          <b>Phân tích</b> · {item.explanation}
                        </p>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
