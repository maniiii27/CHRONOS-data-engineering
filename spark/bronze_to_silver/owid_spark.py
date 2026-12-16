import sys,re
from pyspark.sql import SparkSession,functions as F,Window
from pyspark.sql.types import StructType,StructField,StringType
b=sys.argv[1]; assert re.fullmatch(r'[A-Za-z0-9_-]+',b)
s=SparkSession.builder.appName('CHRONOS OWID '+b).getOrCreate()
s.conf.set('spark.sql.session.timeZone','UTC')
s.conf.set('spark.sql.shuffle.partitions','8')
base='hdfs://master-node:9000/chronos/'
bronze=base+'bronze/owid/'+b+'/'

silver=base+'silver/innovation/'+b+'_v2'
gold=base+'gold/innovation/'+b+'_v2'


# Explicit strings preserve source values and leading zeros.
fields='country_name requested_year header_year value_raw cell_html cell_annotations indicator_slug source source_url scraped_at'.split()
def read(path,cols):
 return s.read.option('header',True).option('multiLine',True).option('escape','"').option('mode','FAILFAST').schema(StructType([StructField(c,StringType(),True) for c in cols])).csv(path)
def unique(df,keys):
 assert df.groupBy(*keys).count().filter('count > 1').limit(1).count()==0,keys
raw=read(bronze+'data/observations.csv',fields)
key=['indicator_slug','requested_year','country_name']; unique(raw,key)
assert raw.filter(F.col('requested_year')!=F.col('header_year')).count()==0
assert raw.filter(~F.col('requested_year').cast('int').between(1990,2024)).count()==0
cross=read(bronze+'evidence/owid_crosswalk.csv',['country_name','entity_id','decision','reason'])
yr=read(bronze+'evidence/owid_year_review.csv',['indicator_slug','requested_year','decision','reason'])
cell=read(bronze+'evidence/owid_cell_review.csv',key+['decision','reason'])
unique(cross,['country_name']); unique(yr,key[:2]); unique(cell,key)
assert cross.filter(F.col('decision').isNull()|~F.col('decision').isin('MAP','EXCLUDE')|F.col('reason').isNull()|(F.trim('reason')=='')).count()==0
for review in (yr,cell):
 assert review.filter(F.col('decision').isNull()|~F.col('decision').isin('EXACT','HOLD')|F.col('reason').isNull()|(F.trim('reason')=='')).count()==0
assert cross.filter((F.col('decision')=='MAP') & (F.col('entity_id').isNull()|(F.trim('entity_id')==''))).count()==0
assert cross.filter((F.col('decision')=='EXCLUDE') & F.col('entity_id').isNotNull() & (F.trim('entity_id')!='')).count()==0
unique(cross.filter("decision='MAP'"),['entity_id'])
assert raw.select('country_name').distinct().join(cross,'country_name','left_anti').count()==0
assert raw.select(*key[:2]).distinct().join(yr,key[:2],'left_anti').count()==0
assert cell.join(raw,key,'left_anti').count()==0
dim=read(base+'reference/dim_country.csv','entity_id source_country_name country_name iso_alpha2 iso_alpha3 m49_code entity_type include_in_country_ranking'.split()).select('entity_id',F.col('country_name').alias('canonical_name'),'include_in_country_ranking')
unique(dim,['entity_id']); assert cross.filter("decision='MAP'").join(dim,'entity_id','left_anti').count()==0
cross=cross.select('country_name','entity_id',F.col('decision').alias('map_decision'),F.col('reason').alias('map_reason'))
yr=yr.select(*key[:2],F.col('decision').alias('year_decision'),F.col('reason').alias('year_reason'))
cell=cell.select(*key,F.col('decision').alias('cell_decision'),F.col('reason').alias('cell_reason'))
ids={'annual-patent-applications':('patent_applications','APPLICATIONS'),'patent-applications-per-million':('patent_applications_per_million','APPLICATIONS_PER_MILLION'),'research-spending-gdp':('research_spending_gdp_pct','PCT'),'scientific-publications-per-million':('scientific_publications_per_million','ARTICLES_PER_MILLION')}
lookup=s.createDataFrame([(k,*v) for k,v in ids.items()],['indicator_slug','indicator_id','unit'])
x=raw.join(F.broadcast(cross),'country_name','left').join(F.broadcast(dim),'entity_id','left').join(F.broadcast(yr),key[:2],'left').join(F.broadcast(cell),key,'left').join(F.broadcast(lookup),'indicator_slug','left')
assert x.count()==raw.count(); assert x.filter(F.col('indicator_id').isNull()).count()==0
# Strict displayed numeric grammar; do not strip arbitrary characters.
v=F.trim(F.coalesce(F.col('value_raw'),F.lit('')))
num=F.regexp_replace(v,',','')
valid_format=v.rlike(r'^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?%?$')
num=F.regexp_replace(num,'%$','').cast('double')

nearest_year = F.coalesce(
    F.col('cell_html'), F.lit('')
).contains('closest-time-notice-icon')

exact = (
    (F.coalesce(
        'cell_decision',
        'year_decision',
        F.lit('HOLD')
    ) == 'EXACT')
    & (~nearest_year)
)

x = (
    x.withColumn(
        'year',
        F.col('requested_year').cast('int')
    )
    .withColumn(
        'quality_status',
        F.when(
            v.isin('', '—', '–', '-', '..', '...', 'No data'),
            'MISSING_VALUE'
        )
        .when(~valid_format, 'UNPARSED_VALUE')
        .when(nearest_year, 'NEAREST_YEAR_SUBSTITUTION')
        .when(~exact, 'YEAR_UNVERIFIED')
        .when(
            v.endswith('%') & (F.col('unit') != 'PCT'),
            'UNPARSED_VALUE'
        )
        .otherwise('VALID')
    )
    .withColumn(
        'value',
        F.when(F.col('quality_status') == 'VALID', num)
    )
    .withColumn('source_id', F.lit('OWID'))
    .withColumn(
        'source_file',
        F.lit(bronze + 'data/observations.csv')
    )
    .withColumn('scraped_at', F.to_timestamp('scraped_at'))
    .withColumn('processed_at', F.current_timestamp())
    .cache()
)


assert x.filter(F.col('scraped_at').isNull()).count()==0
x.groupBy('indicator_id','quality_status','map_decision').count().show(100,False)
x.write.mode('errorifexists').partitionBy('indicator_id').parquet(silver+'/observations')
x.groupBy('indicator_id','quality_status','map_decision').count().write.mode('errorifexists').parquet(silver+'/quality')
# Only confirmed geographic IDs are eligible for SQL; unknown-year values
# stay null, but their raw values and reasons remain available in Silver.
obs=x.filter("map_decision='MAP'")
valid=obs.filter("quality_status='VALID' AND lower(include_in_country_ranking)='true'")
w=Window.partitionBy('indicator_id','year'); order=w.orderBy(F.desc('value'))
display=w.orderBy(F.desc('value'),'entity_id')
lag=Window.partitionBy('entity_id','indicator_id').orderBy('year')
r=valid.withColumn('ranking',F.rank().over(order)).withColumn('display_position',F.row_number().over(display)).withColumn('previous_rank',F.lag('ranking').over(lag)).withColumn('previous_year',F.lag('year').over(lag)).withColumn('rank_change',F.when(F.col('previous_year')==F.col('year')-1,F.col('previous_rank')-F.col('ranking')))
r.write.mode('errorifexists').partitionBy('indicator_id').parquet(gold+'/rankings')
# Cross-source descriptive analysis: match GDP and population from UN Silver.
e=s.read.parquet(base+'silver/economy/observations').filter("quality_status='VALID' AND include_in_country_ranking=true AND year BETWEEN 1990 AND 2024")
e=e.filter(F.col('indicator').isin('gdp_current_usd','population')).groupBy('entity_id','year').pivot('indicator',['gdp_current_usd','population']).agg(F.first('value'))
joined=valid.join(e,['entity_id','year'],'left')
joined.write.mode('errorifexists').parquet(gold+'/economy_innovation')
# Existing MySQL schema: SQL-ready rows, one file/table, UTC timestamps.
obscols='entity_id indicator_id year source_id value unit value_raw unit_raw quality_status source_file scraped_at processed_at'.split()
rankcols='entity_id indicator_id year source_id ranking display_position previous_rank previous_year rank_change processed_at'.split()
obs=obs.withColumn('unit_raw',F.col('unit'))
# Source unit is the reviewed displayed unit; no inferred precision.
assert obs.filter(F.length('value_raw')>255).count()==0
for name,df,cols in [('observations',obs,obscols),('country_rankings',r,rankcols)]:
 out=df.select(*cols); unique(out,cols[:4]); n=out.count(); print('SQL READY',name,n,flush=True)
 if n==0: raise RuntimeError('No SQL-ready rows: review temporal/geographic decisions')
 out.coalesce(1).write.mode('errorifexists').option('header',True).option('nullValue','\\N').option('timestampFormat','yyyy-MM-dd HH:mm:ss.SSSSSS').csv(gold+'/sql_ready/'+name)
s.stop()
