import ResultLookup from '../../../components/ResultLookup';

export const metadata = { title: 'Results' };

export default function ResultsPage() {
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <div className="crumbs">Home / Results</div>
          <h1>Look up a result card by seat number.</h1>
          <p className="lede">
            Choose the class and enter the seat number issued by the examination office. Incomplete papers show as pending until every subject is entered.
          </p>
        </div>
      </section>
      <section className="band">
        <div className="wrap" style={{ maxWidth: 820 }}>
          <ResultLookup />
        </div>
      </section>
    </>
  );
}
