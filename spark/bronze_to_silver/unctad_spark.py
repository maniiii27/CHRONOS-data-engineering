import sys,re
from pyspark.sql import SparkSession, functions as F, Window
from pyspark.sql.types import StructType,StructField,StringType

batch=sys.argv[1]
assert re.fullmatch(r'mani_\d{8}T\d{6}Z',batch)

s=SparkSession.builder.appName('CHRONOS UNCTAD '+batch).getOrCreate()
s.conf.set('spark.sql.session.timeZone','UTC')
s.conf.set('spark.sql.shuffle.partitions','8')

base='hdfs://master-node:9000/chronos/'
bronze=base+'bronze/unctad/'+batch
silver=base+'silver/trade/'+batch
gold=base+'gold/trade/'+batch

fields='country_name economy_code year unit value indicator series_id flow source source_url scraped_at source_row_index'.split()
schema=StructType([StructField(c,StringType(),True) for c in fields])

r=(s.read.option('header',True).option('mode','FAILFAST')
   .schema(schema).csv(bronze+'/data/*.csv')
   .withColumn('source_file',F.input_file_name()).cache())

print('RAW',r.count())

assert r.filter(
    F.col('source').isNull() | (F.col('source')!='UNCTAD') |
    F.col('unit').isNull() | (F.col('unit')!='Millions of US$ at current prices') |
    F.col('year').isNull() | ~F.col('year').rlike(r'^\d{4}$') |
    ~F.col('year').cast('int').between(1990,2025) |
    F.col('flow').isNull() | ~F.col('flow').isin('exports','imports') |
    F.col('indicator').isNull() |
    (F.col('indicator')!=F.concat(F.lit('merchandise_'),F.col('flow'),F.lit('_usd'))) |
    F.col('country_name').isNull() | F.col('value').isNull()
).count()==0

keys=['country_name','year','indicator']
assert r.groupBy(*keys).agg(F.countDistinct('value').alias('n')).filter('n != 1').count()==0

provenance=r.groupBy(*keys).agg(
    F.sort_array(F.collect_set('source_row_index')).alias('source_row_indices'),
    F.count('*').alias('raw_occurrences')
)

w=Window.partitionBy(*keys).orderBy(
    F.col('source_row_index').cast('int'),F.col('source_file')
)

u=(r.withColumn('_rn',F.row_number().over(w))
   .filter('_rn=1').drop('_rn').join(provenance,keys))

assert u.select('flow').distinct().count()==2
assert u.groupBy('country_name','year').agg(
    F.countDistinct('flow').alias('n')
).filter('n != 2').count()==0

m=s.read.option('header',True).csv(bronze+'/evidence/crosswalk.csv')

assert m.groupBy('source_country_name').count().filter('count != 1').count()==0
assert m.filter(
    F.col('decision').isNull() |
    ~F.col('decision').isin('MAP','EXCLUDE') |
    F.col('reason').isNull() |
    (F.trim('reason')=='')
).count()==0

assert m.filter("decision='MAP'").groupBy('entity_id').count().filter('count != 1').count()==0

assert u.select('country_name').distinct().join(
    m,u.country_name==m.source_country_name,'left_anti'
).count()==0

assert m.select('source_country_name').join(
    u.select('country_name').distinct(),
    m.source_country_name==u.country_name,'left_anti'
).count()==0

d=s.read.option('header',True).csv(base+'reference/dim_country.csv')

assert d.groupBy('entity_id').count().filter('count != 1').count()==0
assert m.filter("decision='MAP'").join(d,'entity_id','left_anti').count()==0
assert m.filter(
    "decision='EXCLUDE' AND entity_id IS NOT NULL AND entity_id != ''"
).count()==0

m=m.select(
    F.col('source_country_name').alias('trade_name'),
    'entity_id','decision','reason'
)

d=d.select(
    'entity_id',
    F.col('country_name').alias('canonical_name'),
    'entity_type','include_in_country_ranking'
)

u=u.join(m,u.country_name==m.trade_name,'left').join(d,'entity_id','left')

norm=F.regexp_replace(
    F.regexp_replace('value',r'^\s*(?:\(\d+\)\s*)+',''),
    r'[\s\u00A0\u202F]+',''
)

u=(u.withColumnRenamed('value','value_raw')
   .withColumnRenamed('unit','unit_raw'))

norm=F.regexp_replace(
    F.regexp_replace('value_raw',r'^\s*(?:\(\d+\)\s*)+',''),
    r'[\s\u00A0\u202F]+',''
)

u=(u.withColumn('normalized',norm)
   .withColumn('footnote_raw',F.regexp_extract(
       'value_raw',r'^(\s*(?:\(\d+\)\s*)+)',1
   ))
   .withColumn('value',F.when(
       F.col('normalized').rlike(r'^[+-]?\d+(?:\.\d+)?$'),
       F.col('normalized').cast('double')*F.lit(1000000.0)
   ))
   .withColumn('quality_status',
       F.when(F.col('normalized')=='_','MISSING_UNDERSCORE')
        .when(F.col('normalized')=='..','MISSING_DOUBLE_DOT')
        .when(F.col('value').isNull(),'INVALID_FORMAT')
        .otherwise('VALID')
   )
   .withColumn('unit',F.lit('USD'))
   .withColumn('year',F.col('year').cast('int'))
   .withColumn('scraped_at',F.to_timestamp('scraped_at'))
   .withColumn('processed_at',F.current_timestamp())
   .withColumn('in_chronos_period',F.col('year').between(1990,2024))
   .cache())

assert u.filter(
    "quality_status='INVALID_FORMAT' OR scraped_at IS NULL"
).count()==0

assert u.filter(
    "quality_status='VALID' AND (value < 0 OR isnan(value))"
).count()==0

print('SILVER UNIQUE',u.count())
u.groupBy('flow','quality_status','decision').count().show(100,False)

u.write.mode('errorifexists').partitionBy('indicator').parquet(silver+'/observations')

u.groupBy('indicator','quality_status','decision').count().write.mode(
    'errorifexists'
).parquet(silver+'/quality')

obs=u.filter("decision='MAP'").select(
    'entity_id',
    F.col('indicator').alias('indicator_id'),
    'year',
    F.lit('UNCTAD').alias('source_id'),
    'value','unit','value_raw','unit_raw','quality_status',
    'source_file','scraped_at','processed_at'
)

assert obs.groupBy(
    'entity_id','indicator_id','year','source_id'
).count().filter('count != 1').count()==0

q=u.filter(
    "decision='MAP' AND quality_status='VALID' AND in_chronos_period "
    "AND lower(include_in_country_ranking) IN ('true','1','yes')"
)

rankw=Window.partitionBy('indicator','year').orderBy(F.desc('value'))
dispw=Window.partitionBy('indicator','year').orderBy(F.desc('value'),'entity_id')
lagw=Window.partitionBy('entity_id','indicator').orderBy('year')

ranks=(q.withColumn('ranking',F.rank().over(rankw))
       .withColumn('display_position',F.row_number().over(dispw))
       .withColumn('previous_rank',F.lag('ranking').over(lagw))
       .withColumn('previous_year',F.lag('year').over(lagw))
       .withColumn('rank_change',F.when(
           F.col('year')-F.col('previous_year')==1,
           F.col('previous_rank')-F.col('ranking')
       )))

ranks.write.mode('errorifexists').partitionBy('indicator').parquet(gold+'/rankings')

rank_sql=ranks.select(
    'entity_id',
    F.col('indicator').alias('indicator_id'),
    'year',
    F.lit('UNCTAD').alias('source_id'),
    'ranking','display_position','previous_rank',
    'previous_year','rank_change','processed_at'
)

trade=(u.filter(
    "decision='MAP' AND quality_status='VALID' AND in_chronos_period"
).groupBy('entity_id','year')
 .pivot('flow',['exports','imports']).agg(F.first('value')))

gdp=(s.read.parquet(base+'silver/economy/observations')
     .filter(
         "indicator='gdp_current_usd' AND quality_status='VALID' "
         "AND in_chronos_period"
     )
     .select('entity_id','year',F.col('value').alias('gdp_usd')))

assert gdp.groupBy('entity_id','year').count().filter('count != 1').count()==0
assert gdp.count()>0, 'Confirm existing nominal GDP indicator ID'

world=trade.filter(
    "entity_id='GLOBAL_001'"
).select('year',F.col('exports').alias('world_exports_usd'))

analytics=(trade.join(gdp,['entity_id','year'],'left')
 .join(world,'year','left')
 .withColumn('trade_balance_usd',F.col('exports')-F.col('imports'))
 .withColumn('trade_openness_pct',F.when(
     F.col('gdp_usd')>0,
     (F.col('exports')+F.col('imports'))/F.col('gdp_usd')*100
 ))
 .withColumn('export_dependency_pct',F.when(
     F.col('gdp_usd')>0,
     F.col('exports')/F.col('gdp_usd')*100
 ))
 .withColumn('global_export_share_pct',F.when(
     F.col('world_exports_usd')>0,
     F.col('exports')/F.col('world_exports_usd')*100
 )))

analytics.write.mode('errorifexists').parquet(gold+'/analytics')

for name,frame in [
    ('observations',obs),
    ('country_rankings',rank_sql)
]:
    print('SQL READY',name,frame.count())
    frame.coalesce(1).write.mode('errorifexists').option(
        'header',True
    ).option(
        'nullValue','\\N'
    ).option(
        'timestampFormat','yyyy-MM-dd HH:mm:ss.SSSSSS'
    ).csv(gold+'/sql_ready/'+name)

print('SPARK COMPLETE',silver,gold)
s.stop()
