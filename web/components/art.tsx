export function Art({ join = false }: { join?: boolean }) {
  const id = join ? 'violet' : 'aqua'
  return (
    <svg
      viewBox="0 0 150 98"
      className={'art ' + id}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0.85" y2="1">
          <stop stopColor="currentColor" stopOpacity=".47" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".08" />
        </linearGradient>
        <pattern id={id + 'grid'} width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".58" stroke="none" fill="currentColor" />
        </pattern>
      </defs>
      <g opacity=".24" strokeWidth=".8">
        <path
          d="m0 57 73 39 77-41M8 71l92-49M26 85l103-56M5 39l91 50M35 29l100 54M65 95l82-45"
          strokeDasharray="2 4"
        />
      </g>
      <g strokeWidth="1.1">
        <path d="M17 32h6m-3-3v6m96-17h8m-4-4v8m10 46h5m-2.5-2.5v5" />
        <circle cx="12" cy="73" r="1.6" />
        <circle cx="101" cy="85" r="1.5" />
      </g>
      {join ? (
        <g>
          <path d="M58 26 93 7q2-1 4 0l10 5q2 1 2 4v48L73 85l-13-7Z" fill="var(--art-base)" />
          <path d="M58 26 93 7q2-1 4 0l10 5-37 20Z" fill={'url(#' + id + ')'} />
          <path d="m58 26 13 7v51l-13-6z" fill={'url(#' + id + 'grid)'} />
          <path d="m70 33 36-20q3-2 3 2v49L71 85q-2 1-2-2V36q0-2 1-3Z" fill={'url(#' + id + ')'} />
          <path d="m78 39 23-13v34L78 74Z" fill="var(--art-base)" />
          <path d="m78 39 23-13v34L78 74Z" fill={'url(#' + id + 'grid)'} opacity=".45" />
          <path d="m28 53 26 14 11-6-26-14z" stroke="none" fill="currentColor" opacity=".15" />
          <path d="m26 47 22 12-1 10 23-4-22-27v11L26 37z" fill="var(--art-base)" strokeWidth="2" />
          <path d="m26 47 22 12-1 10 23-4-22-27v11L26 37z" fill={'url(#' + id + ')'} />
        </g>
      ) : (
        <>
          {[31, 16, 1].map((n) => (
            <g transform={'translate(0 ' + n + ')'} key={n}>
              <path d="M27 31v5q0 3 4 5l34 18q5 3 11 0l35-18q4-2 4-5v-5Z" fill="var(--art-base)" />
              <path
                d="M27 31v5q0 3 4 5l34 18q5 3 11 0l35-18q4-2 4-5v-5Z"
                fill={'url(#' + id + 'grid)'}
                opacity=".66"
              />
              <path
                d="M30 27 66 8q5-2 10 0l36 19q6 4 0 7L76 53q-5 3-10 0L30 34q-6-3 0-7Z"
                fill="var(--art-base)"
              />
              <path
                d="M30 27 66 8q5-2 10 0l36 19q6 4 0 7L76 53q-5 3-10 0L30 34q-6-3 0-7Z"
                fill={'url(#' + id + ')'}
              />
            </g>
          ))}
          <path d="m60 26 22 12m0-12L60 38" strokeWidth="4" />
        </>
      )}
    </svg>
  )
}
