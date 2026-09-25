import { useState } from "react";
import type { FormEvent } from "react";
import { SearchIcon } from "@/components/icons/Icon";
import styles from "./SearchBar.module.css";

type SearchBarProps = {
  initialValue?: string;
  placeholder?: string;
  onSearch: (keyword: string) => void;
  className?: string;
};

/**
 * 通过调用方提供的回调提交搜索词。
 * @param props
 * @return
 */
const SearchBar = ({ initialValue = "", placeholder = "搜索", onSearch, className = "" }: SearchBarProps) => {
  const [keyword, setKeyword] = useState(initialValue);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const q = keyword.trim();
    if (!q) return;
    onSearch(q);
  };

  return (
    <form className={`${styles.bar} ${className}`} onSubmit={submit}>
      <input
        className={styles.input}
        value={keyword}
        onChange={event => setKeyword(event.target.value)}
        placeholder={placeholder}
        aria-label="搜索"
      />
      <button type="submit" className={styles.button} aria-label="搜索">
        <SearchIcon size={17} />
      </button>
    </form>
  );
};

export default SearchBar;
