import styles from './Policy.module.css';

type Props = { head: string[]; rows: string[][] };

/**
 * A table that stacks on a phone. The roles are spelled out because browsers
 * stop treating a table as one once CSS lays it out another way.
 */
const PolicyTable = ({ head, rows }: Props) => (
    <table role="table" className={styles.table}>
        <thead role="rowgroup">
            <tr role="row">
                {head.map((title) => (
                    <th key={title} role="columnheader" scope="col">
                        {title}
                    </th>
                ))}
            </tr>
        </thead>
        <tbody role="rowgroup">
            {rows.map((cells) => (
                <tr key={cells[0]} role="row">
                    {cells.map((cell) => (
                        <td key={cell} role="cell">
                            {cell}
                        </td>
                    ))}
                </tr>
            ))}
        </tbody>
    </table>
);

export default PolicyTable;
