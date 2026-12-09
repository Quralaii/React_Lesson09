const REPO_URL = 'https://github.com/Quralaii/React_Lesson09'

/** Подвал страницы: прижимается к низу (mt-auto) и не зависит от содержимого. */
export function Footer() {
  return (
    <footer className="text-muted-foreground mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs">
      <span>Демо-проект · данные хранятся в вашем браузере</span>
      <a
        href={REPO_URL}
        target="_blank"
        rel="noreferrer"
        className="hover:text-foreground underline-offset-4 hover:underline"
      >
        Исходный код на GitHub
      </a>
    </footer>
  )
}
